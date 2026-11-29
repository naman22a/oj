import { MikroORM } from '@mikro-orm/core';
import config from '../config/mikro-orm.config.js';
import type { PostgreSqlDriver } from '@mikro-orm/postgresql';

let ormInstance: MikroORM<PostgreSqlDriver> | null = null;

export async function getORM() {
    if (ormInstance) return ormInstance;

    try {
        ormInstance = await MikroORM.init<PostgreSqlDriver>(config);
        return ormInstance;
    } catch (error) {
        ormInstance = null;
        throw error;
    }
}

export const getEM = async () => {
    const orm = await getORM();
    return orm.em.fork();
};

export const closeORM = async () => {
    if (ormInstance) {
        await ormInstance.close(true);
        ormInstance = null;
    }
};
