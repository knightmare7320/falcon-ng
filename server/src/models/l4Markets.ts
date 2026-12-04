import { NotFoundError } from "../errors.ts";
export default class l4Markets {
  static get(db, params, result) {
    const sqlStr = 'CALL FalconCode.getL4Markets(?)';
    const sqlParams = [
      params.regionId
    ]
    db.query(
      sqlStr,
      sqlParams,
      function(err, results) {
        if (err) {
          result(err, null);
          return;
        }
        result(null, results[0]);
      }
    );      
  }

  static getPerf(db, params, result) {
    const sqlStr = 'CALL FalconCode.getL4MarketsPerf(?, ?, ?, ?, ?, ?)';
    const sqlParams = [
      params.regionId,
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
        // An unknown id returns no header row. Report that as an error response;
        // throwing inside this driver callback would crash the whole server.
        const header = results[0] && results[0][0];
        if (!header) {
          result(new NotFoundError("Region not found."), null);
          return;
        }
        let payload;
        try {
          payload = {
            "id": header.groupId ,
            "name": header.groupName,
            "totalRowCount": header.totalRowCount,
            "rows": results[1].map(({l4MarketId, l4MarketName, ...row}) => {return {id: l4MarketId, name: l4MarketName, ...row}})
          };
        } catch (error) {
          console.error(error);
          result(error, null);
          return;
        }
        result(null, payload);
      }
    );      
  }
}