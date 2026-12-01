#!/bin/bash
# MySQL 8 defaults to caching_sha2_password, which requires TLS or RSA
# public key retrieval. Neither is configured in this stack, so we switch
# the app user to mysql_native_password for plain TCP connections inside
# the Docker network.
#
# This runs at container init via /docker-entrypoint-initdb.d/ (before the
# .sql files, since 05 sorts before 10). On an existing volume it won't
# re-run automatically; use the manual command in the comment below.
#
# To apply to a running container:
#   docker exec -it falcon_mysql mysql -u root -p \
#     -e "ALTER USER '${MYSQL_USER}'@'%' IDENTIFIED WITH mysql_native_password BY '${MYSQL_PASSWORD}'; FLUSH PRIVILEGES;"

mysql -u root -p"${MYSQL_ROOT_PASSWORD}" <<-EOSQL
  ALTER USER '${MYSQL_USER}'@'%' IDENTIFIED WITH mysql_native_password BY '${MYSQL_PASSWORD}';
  FLUSH PRIVILEGES;
EOSQL
