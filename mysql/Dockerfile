FROM mysql:latest

# Copy config before switching to mysql user (needs root to write /etc/mysql)
COPY ./config/falcon.cnf /etc/mysql/conf.d/falcon.cnf

RUN mkdir /app && chown mysql:mysql /app
USER mysql
WORKDIR /app
COPY ./ddl/* /docker-entrypoint-initdb.d/
COPY ./dml/* /docker-entrypoint-initdb.d/
COPY ./procedures/* /docker-entrypoint-initdb.d/
