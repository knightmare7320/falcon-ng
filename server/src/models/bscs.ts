import { NotFoundError } from "../errors.ts";

export default class Bscs {
  static get(db, params, result) {
    const sqlStr = 'CALL FalconCode.getBscs(?, ?)';
    const sqlParams = [
      params.mscId,
      params.equipmentVendorId,
    ]
    db.query(
      sqlStr,
      sqlParams,
      function(err, results) {
        if (err) {
          result(err, null);
          return;
        }
        result(null, {
            "rows": results[0]
        });
      }
    );      
  }

  static getPerf(db, params, result) {
    const sqlStr = 'CALL FalconCode.getBscsPerf(?, ?, ?, ?, ?, ?, ?)';
    const sqlParams = [
      params.mscId,
      params.equipmentVendorId,
      params.filterString,
      params.orderBy,
      params.orderDir,
      params.pageNumber,
      params.pageSize,
    ];
    db.query(
      sqlStr,
      sqlParams,
      function(err, results) {
        if (err) {
          result(err, null);
          return;
        }
        // The header row always exists. An MSC that was asked for but is unknown has no name.
        const header = results[0] && results[0][0];
        if (!header || (params.mscId != null && header.mscName == null)) {
          result(new NotFoundError("MSC not found."), null);
          return;
        }
        let payload;
        try {
          payload = {
            "mscName": header.mscName,
            "totalRowCount": header.totalRowCount,
            "rows": results[1]
          };
        } catch (error) {
          result(error, null);
          return;
        }
        result(null, payload);
      }
    );      
  }
}