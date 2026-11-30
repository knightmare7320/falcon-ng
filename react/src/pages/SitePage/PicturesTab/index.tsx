import "./index.css";

// TODO: implement picture caption fetch from /pictures/text/:cascadeCode/:picture
function getText(_cascadeCode:string, _picture:string) {
  return "";
}

export default function PicturesTab({cascadeCode, pictures}:{cascadeCode:string, pictures:string[]}) {
  return <>
    { pictures.map(
      (picture, index) =>
        <div className="responsive" key={index}>
          <div className="gallery">
            <img src={`/pictures/image/${cascadeCode}/${picture}?width=800&height=800`} alt="Site Picture" width="600" height="400" />
            <div className="desc">{getText(cascadeCode, picture)}</div>
          </div>
        </div>
    )}

    <div className="clearfix"></div>
  </>;
}
