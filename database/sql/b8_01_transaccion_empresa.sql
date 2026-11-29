\set ON_ERROR_STOP on

BEGIN;

SELECT
    e.id_empresa AS empresa_prueba,
    e.id_usuario AS usuario_prueba
FROM public.empresa e
JOIN public.usuario u
    ON u.id_usuario = e.id_usuario
WHERE e.estado_aprobacion = true
    AND u.estado_cuenta = true
ORDER BY e.id_empresa
LIMIT 1
\gset

\echo ===== ESTADO ORIGINAL =====

SELECT
    e.id_empresa,
    e.estado_aprobacion,
    u.estado_cuenta
FROM public.empresa e
JOIN public.usuario u
    ON u.id_usuario = e.id_usuario
WHERE e.id_empresa = :empresa_prueba;

\echo ===== MODIFICAR AMBAS TABLAS =====

UPDATE public.empresa
SET estado_aprobacion = false
WHERE id_empresa = :empresa_prueba;

UPDATE public.usuario
SET estado_cuenta = false
WHERE id_usuario = :usuario_prueba;

\echo ===== ESTADO DENTRO DE LA TRANSACCION =====

SELECT
    e.id_empresa,
    e.estado_aprobacion,
    u.estado_cuenta
FROM public.empresa e
JOIN public.usuario u
    ON u.id_usuario = e.id_usuario
WHERE e.id_empresa = :empresa_prueba;

ROLLBACK;

\echo ===== ESTADO RESTAURADO =====

SELECT
    e.id_empresa,
    e.estado_aprobacion,
    u.estado_cuenta
FROM public.empresa e
JOIN public.usuario u
    ON u.id_usuario = e.id_usuario
WHERE e.id_empresa = :empresa_prueba;
