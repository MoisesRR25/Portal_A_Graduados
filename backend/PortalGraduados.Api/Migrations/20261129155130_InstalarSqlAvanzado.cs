using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PortalGraduados.Api.Migrations
{
    public partial class InstalarSqlAvanzado : Migration
    {
        protected override void Up(
            MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
CREATE INDEX IF NOT EXISTS ix_oferta_estado_area_fecha
ON public.oferta (
    estado,
    lower(area),
    fecha_publicacion DESC,
    id_oferta DESC
);



-- ==========================================
-- VISTA 1: GRADUADOS POR AREA
-- RF-12
-- ==========================================

CREATE OR REPLACE VIEW public.vw_graduados_por_area AS
SELECT
    COALESCE(
        NULLIF(TRIM(area_trabajo), ''),
        'Sin especificar'
    ) AS area,
    COUNT(*) AS total_graduados,
    COUNT(*) FILTER (
        WHERE verificado
    ) AS verificados,
    COUNT(*) FILTER (
        WHERE NOT verificado
    ) AS pendientes
FROM public.graduado
GROUP BY 1;


-- ==========================================
-- VISTA 2: EMPLEABILIDAD POR AREA
-- RF-12
-- ==========================================

CREATE OR REPLACE VIEW public.vw_empleabilidad_area AS
SELECT
    COALESCE(
        NULLIF(TRIM(area_trabajo), ''),
        'Sin especificar'
    ) AS area,

    COUNT(*) AS total,

    COUNT(*) FILTER (
        WHERE LOWER(TRIM(estado_laboral)) = 'empleado'
    ) AS empleados,

    COUNT(*) FILTER (
        WHERE LOWER(TRIM(estado_laboral)) = 'desempleado'
    ) AS desempleados,

    ROUND(
        100.0 * COUNT(*) FILTER (
            WHERE LOWER(TRIM(estado_laboral)) = 'empleado'
        ) /
        NULLIF(
            COUNT(*) FILTER (
                WHERE LOWER(TRIM(estado_laboral))
                IN ('empleado', 'desempleado')
            ), 0
        ), 2
    ) AS tasa_empleabilidad

FROM public.graduado
GROUP BY 1;


-- ==========================================
-- VISTA 3: OFERTAS VIGENTES
-- RF-08, RF-09
-- ==========================================

CREATE OR REPLACE VIEW public.vw_ofertas_vigentes AS
SELECT
    o.*,
    e.nombre_comercial AS nombre_empresa
FROM public.oferta o
JOIN public.empresa e
    ON e.id_empresa = o.id_empresa
JOIN public.usuario u
    ON u.id_usuario = e.id_usuario
WHERE o.estado = 'Publicada'
    AND o.fecha_cierre > (NOW() AT TIME ZONE 'UTC')
    AND e.estado_aprobacion
    AND u.estado_cuenta;


-- ==========================================
-- FUNCION 1: TOTAL DE POSTULACIONES
-- RF-12
-- ==========================================

CREATE OR REPLACE FUNCTION public.fn_total_postulaciones(
    p_id_oferta integer
)
RETURNS bigint
LANGUAGE sql
STABLE
AS $$
    SELECT COUNT(*)
    FROM public.postulacion
    WHERE id_oferta = p_id_oferta;
$$;


-- ==========================================
-- FUNCION 2: MATCHING DE OFERTAS
-- RF-17
-- ==========================================

CREATE OR REPLACE FUNCTION public.fn_ofertas_afines(
    p_id_graduado integer
)
RETURNS TABLE (
    id_oferta integer,
    cargo varchar,
    coincidencias bigint
)
LANGUAGE sql
STABLE
AS $$
    SELECT
        o.id_oferta,
        o.cargo,
        COUNT(DISTINCT gh.id_habilidad)
    FROM public.graduado g

    JOIN public.usuario u
        ON u.id_usuario = g.id_usuario

    JOIN public.vw_ofertas_vigentes o
        ON LOWER(TRIM(o.area)) =
           LOWER(TRIM(g.area_trabajo))

    JOIN public.oferta_habilidad oh
        ON oh.id_oferta = o.id_oferta

    JOIN public.graduado_habilidad gh
        ON gh.id_graduado = g.id_graduado
        AND gh.id_habilidad = oh.id_habilidad

    WHERE g.id_graduado = p_id_graduado
        AND g.verificado
        AND g.consentimiento
        AND u.estado_cuenta

    GROUP BY o.id_oferta, o.cargo

    ORDER BY
        COUNT(DISTINCT gh.id_habilidad) DESC,
        o.id_oferta;
$$;


-- ==========================================
-- PROCEDIMIENTO 1: APROBAR EMPRESA
-- RF-14
-- ==========================================

CREATE OR REPLACE PROCEDURE public.sp_aprobar_empresa(
    p_id_empresa integer,
    p_aprobada boolean
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_id_usuario integer;
BEGIN

    IF p_aprobada IS NULL THEN
        RAISE EXCEPTION 'Debe indicar el estado de aprobacion';
    END IF;

    SELECT id_usuario
    INTO v_id_usuario
    FROM public.empresa
    WHERE id_empresa = p_id_empresa
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'La empresa no existe';
    END IF;

    UPDATE public.empresa
    SET estado_aprobacion = p_aprobada
    WHERE id_empresa = p_id_empresa;

    UPDATE public.usuario
    SET estado_cuenta = p_aprobada
    WHERE id_usuario = v_id_usuario;

END;
$$;


-- ==========================================
-- PROCEDIMIENTO 2: CERRAR OFERTAS VENCIDAS
-- RF-07, RF-19
-- ==========================================

CREATE OR REPLACE PROCEDURE
public.sp_cerrar_ofertas_vencidas()
LANGUAGE plpgsql
AS $$
BEGIN

    UPDATE public.oferta
    SET estado = 'Cerrada'
    WHERE estado = 'Publicada'
        AND fecha_cierre <=
            (NOW() AT TIME ZONE 'UTC');

END;
$$;


-- ==========================================
-- PROCEDIMIENTO 3: LEER NOTIFICACIONES
-- ==========================================

CREATE OR REPLACE PROCEDURE
public.sp_marcar_notificaciones_leidas(
    p_id_usuario integer
)
LANGUAGE plpgsql
AS $$
BEGIN

    UPDATE public.notificacion
    SET leida = true
    WHERE id_usuario = p_id_usuario
        AND NOT leida;

END;
$$;


-- ==========================================
-- TRIGGER 1: ACTUALIZACION DEL PERFIL
-- RF-04
-- ==========================================

CREATE OR REPLACE FUNCTION
public.fn_actualizar_fecha_graduado()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN

    NEW.fecha_ultima_actualizacion :=
        clock_timestamp() AT TIME ZONE 'UTC';

    RETURN NEW;

END;
$$;

DROP TRIGGER IF EXISTS
    trg_actualizar_fecha_graduado
ON public.graduado;

CREATE TRIGGER trg_actualizar_fecha_graduado
BEFORE UPDATE ON public.graduado
FOR EACH ROW
EXECUTE FUNCTION
    public.fn_actualizar_fecha_graduado();


-- ==========================================
-- TRIGGER 2: VALIDAR POSTULACION
-- RF-19
-- ==========================================

CREATE OR REPLACE FUNCTION
public.fn_validar_postulacion()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    v_estado varchar;
    v_fecha_cierre timestamp;
    v_empresa_activa boolean;
BEGIN

    SELECT
        o.estado,
        o.fecha_cierre,
        e.estado_aprobacion AND u.estado_cuenta

    INTO
        v_estado,
        v_fecha_cierre,
        v_empresa_activa

    FROM public.oferta o

    JOIN public.empresa e
        ON e.id_empresa = o.id_empresa

    JOIN public.usuario u
        ON u.id_usuario = e.id_usuario

    WHERE o.id_oferta = NEW.id_oferta
    FOR SHARE OF o, e, u;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'La oferta no existe';
    END IF;

    IF v_estado IS DISTINCT FROM 'Publicada'
        OR v_fecha_cierre <=
            (clock_timestamp() AT TIME ZONE 'UTC')
        OR v_empresa_activa IS DISTINCT FROM true
    THEN

        RAISE EXCEPTION
            'No se puede postular a una oferta no disponible'
            USING ERRCODE = '23514';

    END IF;

    RETURN NEW;

END;
$$;

DROP TRIGGER IF EXISTS
    trg_validar_postulacion
ON public.postulacion;

CREATE TRIGGER trg_validar_postulacion
BEFORE INSERT OR UPDATE OF id_oferta
ON public.postulacion
FOR EACH ROW
EXECUTE FUNCTION public.fn_validar_postulacion();


-- ==========================================
-- PERMISOS
-- ==========================================

REVOKE ALL ON public.vw_graduados_por_area FROM PUBLIC;
REVOKE ALL ON public.vw_empleabilidad_area FROM PUBLIC;
REVOKE ALL ON public.vw_ofertas_vigentes FROM PUBLIC;

REVOKE EXECUTE ON FUNCTION
    public.fn_total_postulaciones(integer)
FROM PUBLIC;

REVOKE EXECUTE ON FUNCTION
    public.fn_ofertas_afines(integer)
FROM PUBLIC;

REVOKE EXECUTE ON PROCEDURE
    public.sp_aprobar_empresa(integer, boolean)
FROM PUBLIC;

REVOKE EXECUTE ON PROCEDURE
    public.sp_cerrar_ofertas_vencidas()
FROM PUBLIC;

REVOKE EXECUTE ON PROCEDURE
    public.sp_marcar_notificaciones_leidas(integer)
FROM PUBLIC;

REVOKE EXECUTE ON FUNCTION
    public.fn_actualizar_fecha_graduado()
FROM PUBLIC;

REVOKE EXECUTE ON FUNCTION
    public.fn_validar_postulacion()
FROM PUBLIC;


""");
        }

        protected override void Down(
            MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
DROP TRIGGER IF EXISTS trg_validar_postulacion
ON public.postulacion;

DROP TRIGGER IF EXISTS trg_actualizar_fecha_graduado
ON public.graduado;

DROP FUNCTION IF EXISTS
public.fn_validar_postulacion();

DROP FUNCTION IF EXISTS
public.fn_actualizar_fecha_graduado();

DROP FUNCTION IF EXISTS
public.fn_ofertas_afines(integer);

DROP FUNCTION IF EXISTS
public.fn_total_postulaciones(integer);

DROP PROCEDURE IF EXISTS
public.sp_aprobar_empresa(integer, boolean);

DROP PROCEDURE IF EXISTS
public.sp_cerrar_ofertas_vencidas();

DROP PROCEDURE IF EXISTS
public.sp_marcar_notificaciones_leidas(integer);

DROP VIEW IF EXISTS public.vw_ofertas_vigentes;
DROP VIEW IF EXISTS public.vw_empleabilidad_area;
DROP VIEW IF EXISTS public.vw_graduados_por_area;

DROP INDEX IF EXISTS
public.ix_oferta_estado_area_fecha;
""");
        }
    }
}
