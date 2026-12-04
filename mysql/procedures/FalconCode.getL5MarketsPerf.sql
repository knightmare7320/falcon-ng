DROP PROCEDURE IF EXISTS FalconCode.getL5MarketsPerf;

DELIMITER $$
$$
CREATE PROCEDURE FalconCode.getL5MarketsPerf (
   IN in_L4_MARKET_ID INT,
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

   SET in_FILTER_STR = lower(coalesce(trim(in_FILTER_STR), ''));

   -- Header row: the L4 market being browsed (with its region as parent) and how
   -- many L5 markets match the filter. Always returns exactly one row.
   SELECT   r.id    parentId
          , r.name  parentName
          , l4.id   groupId
          , l4.name groupName
          , (  SELECT count(*)
               FROM   FalconData.L5Market l5
               WHERE  l5.l4MarketId = l4.id
               AND    lower(l5.name) like CONCAT('%', in_FILTER_STR, '%')
            )       totalRowCount
   FROM     FalconData.L4Market l4
            JOIN FalconData.Region r ON r.id = l4.regionId
   WHERE    l4.id = in_L4_MARKET_ID;
     
   SELECT   id   l5MarketId
          , name l5MarketName
          , null setupAttempts
          , null primaryBlocks
          , null accessFailures
          , null successulCalls
          , null primaryDrops
          , null primaryErlangs
   FROM     FalconData.L5Market 
   WHERE    l4MarketId = in_L4_MARKET_ID
   AND      lower(name) like CONCAT('%', in_FILTER_STR, '%')
   ORDER BY case when in_ORDER_BY = 'name' and in_ORDER_DIR = 'asc'  then name end asc 
          , case when in_ORDER_BY = 'name' and in_ORDER_DIR = 'desc' then name end desc
          , name ASC
   LIMIT    in_PAGE_SIZE offset v_OFFSET;
END
$$
DELIMITER ;

GRANT EXECUTE ON PROCEDURE FalconCode.getL5MarketsPerf TO falcon;