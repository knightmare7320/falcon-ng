import { NotFoundError } from "../errors.ts";

export default class Sites {
  static getPerf(db, params, result) {
    const sqlStr = 'CALL FalconCode.getOrgClusterSitesPerf(?, ?, ?, ?, ?, ?)';
    const sqlParams = [
      params.groupId,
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
        // An unknown cluster id returns no header row. Report that as a not-found
        // error; throwing inside this driver callback would crash the whole server.
        const header = results[0] && results[0][0];
        if (!header) {
          result(new NotFoundError("Org cluster not found."), null);
          return;
        }
        let payload;
        try {
          payload = {
            "parentId": header.parentId,
            "parentName": header.parentName,
            "id": header.groupId,
            "name": header.groupName,
            "totalRowCount": header.totalRowCount,
            "rows": results[1].map(({siteId, cascadeCode, siteName, ...row}) => {return {id: siteId, name: cascadeCode, description: siteName, ...row}})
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
