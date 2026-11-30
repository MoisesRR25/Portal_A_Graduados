\set ON_ERROR_STOP on

BEGIN;

CREATE TEMP TABLE oferta (
    LIKE public.oferta
    INCLUDING IDENTITY
    INCLUDING CONSTRAINTS
) ON COMMIT DROP;

ALTER TABLE pg_temp.oferta
    ADD PRIMARY KEY (id_oferta);

CREATE INDEX ix_b9_empresa
    ON pg_temp.oferta (id_empresa);

\echo ===== GENERAR DATOS DE PRUEBA =====

\ir b4_01_datos_prueba.sql

SELECT COUNT(*) AS total_ofertas_prueba
FROM pg_temp.oferta;

\echo ===== SIN INDICE ESPECIALIZADO: PRUEBA 1 =====

\ir b4_02_consulta_explain.sql

\echo ===== SIN INDICE ESPECIALIZADO: PRUEBA 2 =====

\ir b4_02_consulta_explain.sql

\echo ===== CREAR INDICE COMPUESTO =====

CREATE INDEX ix_b9_estado_area_fecha
    ON pg_temp.oferta (
        estado,
        lower(area),
        fecha_publicacion DESC,
        id_oferta DESC
    );

ANALYZE pg_temp.oferta;

\echo ===== CON INDICE COMPUESTO: PRUEBA 1 =====

\ir b4_02_consulta_explain.sql

\echo ===== CON INDICE COMPUESTO: PRUEBA 2 =====

\ir b4_02_consulta_explain.sql

ROLLBACK;

\echo ===== PRUEBA FINALIZADA =====
