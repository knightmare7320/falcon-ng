import { NotFoundError } from "../errors.ts";
export default class OrgClusters {
  static get(db, params, result) {
    const sqlStr = 'CALL FalconCode.getOrgClusters(?)';
    const sqlParams = [
      params.l5MarketId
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
    const sqlStr = 'CALL FalconCode.getOrgClustersPerf(?, ?, ?, ?, ?, ?)';
    const sqlParams = [
      params.l5MarketId,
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
          result(new NotFoundError("L5 market not found."), null);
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
            "rows": results[1].map(({orgClusterId, orgClusterName, ...row}) => {return {id: orgClusterId, name: orgClusterName, ...row}})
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