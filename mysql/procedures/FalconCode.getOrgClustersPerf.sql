DROP PROCEDURE IF EXISTS FalconCode.getOrgClustersPerf;

DELIMITER $$
$$
CREATE PROCEDURE FalconCode.getOrgClustersPerf (
   IN in_L5_MARKET_ID INT,
   IN in_FILTER_STR   VARCHAR(50),
   IN in_ORDER_BY     VARCHAR(50),
   IN in_ORDER_DIR    VARCHAR(10),
   IN in_PAGE_NUMBER  INT,
   IN in_PAGE_SIZE    INT
)
BEGIN  
   DECLARE v_OFFSET INT;

   SET in_PAGE_NUMBER = IFNULL(in_PAGE_NUMBER, 1);
   SET in_PAGE_SIZE   = IFNULL(in_PAGE_SIZE, 10);
  
   -- Calculate the offset
   SET v_OFFSET = (in_PAGE_NUMBER - 1) * in_PAGE_SIZE;

   SET in_FILTER_STR = lower(
      coalesce(
         trim(in_FILTER_STR), 
         ''
      )
   );

   -- Header row: the L5 market being browsed (with its L4 market as parent) and how
   -- many clusters match the filter. Always returns exactly one row.
   SELECT   l4.id   parentId
          , l4.name parentName
          , l5.id   groupId
          , l5.name groupName
          , (  SELECT count(*)
               FROM   FalconData.OrgCluster oc
               WHERE  oc.l5MarketId = l5.id
               AND    lower(oc.name) like CONCAT('%', in_FILTER_STR, '%')
            )       totalRowCount
   FROM     FalconData.L5Market l5
            JOIN FalconData.L4Market l4 ON l4.id = l5.l4MarketId
   WHERE    l5.id = in_L5_MARKET_ID;               
   
   SELECT   id   orgClusterId
          , name orgClusterName 
          , null setupAttempts
          , null primaryBlocks
          , null accessFailures
          , null successulCalls
          , null primaryDrops
          , null primaryErlangs
   FROM     FalconData.OrgCluster
   WHERE    l5MarketId = in_L5_MARKET_ID
   AND      lower(name) like CONCAT('%', in_FILTER_STR, '%')
   ORDER BY case when in_ORDER_BY = 'name' and in_ORDER_DIR = 'asc'  then name end asc 
          , case when in_ORDER_BY = 'name' and in_ORDER_DIR = 'desc' then name end desc
          , name ASC
   LIMIT    in_PAGE_SIZE offset v_OFFSET;
END 
$$
DELIMITER ;

GRANT EXECUTE ON PROCEDURE FalconCode.getOrgClustersPerf TO falcon;