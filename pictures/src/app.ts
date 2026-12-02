import express, { json, urlencoded } from "express";
import morgan from "morgan";
import sharp from "sharp";
import { promises } from "fs";

const app = express();

app.use(json());
app.use(urlencoded({extended: false}));
app.use(morgan('combined'));

app.use((req, res, next) => {
   res.setHeader("Access-Control-Allow-Origin", "*");
   res.setHeader("Access-Control-Allow-Headers", "Origin, X-Requested-With, Content-Type, Accept, Authorization");
   res.setHeader("Access-Control-Allow-Methods", "GET, POST, PATCH, PUT, DELETE, OPTIONS");
   next();
});

//////

const PICTURES_PATH = process.env.PICTURES_PATH || '/data/pictures';

// Cascade codes and picture selections ("000", "N", ...) are alphanumeric only.
// Validating both keeps user input from ever shaping a path outside PICTURES_PATH.
const ID_PATTERN = /^[A-Z0-9]+$/;

// Image request limits. Bad values are rejected (400) rather than passed to sharp.
const MAX_DIMENSION = 4000;
const FORMATS = ['webp', 'jpeg', 'png'] as const;
const FITS = ['cover', 'contain', 'fill', 'inside', 'outside'] as const;

function parseDimension(raw: unknown): number | null | 'invalid' {
  if (raw === undefined) return null; // not requested: keep original size
  if (typeof raw !== 'string' || !/^\d+$/.test(raw)) return 'invalid';
  const value = Number(raw);
  return value >= 1 && value <= MAX_DIMENSION ? value : 'invalid';
}

app.get('/list/:cascade_code', async function(req, res) {
  const cascade_code = req.params.cascade_code.toUpperCase();
  if (!ID_PATTERN.test(cascade_code)) {
    return res.status(400).json({ error: 'Invalid cascade code' });
  }

  try {
    await promises.access(`${PICTURES_PATH}/${cascade_code}`);
    const files = await promises.readdir(`${PICTURES_PATH}/${cascade_code}`);
    const fileNames: string[] = [];
    files.forEach(fileName => {
      const splitFile = fileName.split('.');
      if(splitFile[2]==='jpg') {
        if (splitFile[1])
          fileNames.push(splitFile[1])
      }
    });
    res.status(200).json(fileNames);
  } catch (error) {
    res.status(200).send([]);
  }
});

app.get('/image/:cascade_code/:selection', async function(req, res) {
  const cascade_code = req.params.cascade_code.toUpperCase();
  const selection = req.params.selection.toUpperCase();
  if (!ID_PATTERN.test(cascade_code)) {
    return res.status(400).json({ error: 'Invalid cascade code' });
  }
  if (!ID_PATTERN.test(selection)) {
    return res.status(400).json({ error: 'Invalid selection' });
  }

  const width = parseDimension(req.query.width);
  const height = parseDimension(req.query.height);
  if (width === 'invalid' || height === 'invalid') {
    return res.status(400).json({ error: `width and height must be whole numbers from 1 to ${MAX_DIMENSION}` });
  }

  const format = req.query.format === undefined ? 'webp' : req.query.format;
  if (!FORMATS.includes(format as typeof FORMATS[number])) {
    return res.status(400).json({ error: `format must be one of: ${FORMATS.join(', ')}` });
  }
  const crop = req.query.crop === undefined ? 'inside' : req.query.crop;
  if (!FITS.includes(crop as typeof FITS[number])) {
    return res.status(400).json({ error: `crop must be one of: ${FITS.join(', ')}` });
  }

  const file = `${PICTURES_PATH}/${cascade_code}/${cascade_code}.${selection}.jpg`;
  try {
    await promises.access(file);
  } catch (error) {
    return res.status(204).send();
  }

  // Process into a buffer (not a pipe) so any failure, such as a corrupt file,
  // is caught here and answered instead of crashing the process on an
  // unhandled stream error.
  let image: Buffer;
  try {
    image = await sharp(file)
      .resize(width, height, { fit: crop as typeof FITS[number] })
      .toFormat(format as typeof FORMATS[number], { quality: 85 })
      .toBuffer();
  } catch (error) {
    console.error(`Image processing failed for ${file}:`, (error as Error).message);
    return res.status(500).json({ error: 'Unable to process image' });
  }

  res.set('Content-Type', `image/${format}`);
  res.send(image);
});

app.get('/text/:cascade_code/:selection', async function(req, res) {
  const cascade_code = req.params.cascade_code.toUpperCase();
  const selection = req.params.selection.toUpperCase();
  if (!ID_PATTERN.test(cascade_code)) {
    return res.status(400).json({ error: 'Invalid cascade code' });
  }
  if (!ID_PATTERN.test(selection)) {
    return res.status(400).json({ error: 'Invalid selection' });
  }

  try {
    const text = await promises.readFile(`${PICTURES_PATH}/${cascade_code}/${cascade_code}.${selection}.txt`, 'utf8');
    res.type('text/plain').send(text);
  } catch (error) {
    res.status(200).send('');
  }
});

//////

// Fallback 404. (app.get('*') is not valid on Express 5; app.use works on 4 and 5.)
app.use(function(req, res){
  res.status(404).json({message: 'Server Error - 404'});
});

export default app;
