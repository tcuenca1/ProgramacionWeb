import {Sequelize} from "sequelize";
export const ormPostgres = new Sequelize(
    process.env.POSTGRES_DB,
    process.env.POSTGRES_USER,
    process.env.POSTGRES_PASSWORD,
    {
        host: process.env.POSTGRES_HOST,
        port: 5432,
        dialect: "postgres",
        logging: console.log,
        dialectOptions: {
            connectionTimeoutMillis: 3000,
            statement_timeout: 3000
        },
        pool:{
            max:5,
            min:0,
            acquire: 5000,
            idle: 10000
        }
    } 
);