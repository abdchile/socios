export type AppEnv = {
  Bindings: {
    DB: D1Database;
    ORG_NOMBRE?: string;
    PREFIJO_TELEFONO?: string;
    ACCESS_TEAM_DOMAIN?: string;
    ACCESS_AUD?: string;
    DEV_SIN_ACCESS?: string;
  };
  Variables: { usuario: string; sinAccess?: boolean };
};
