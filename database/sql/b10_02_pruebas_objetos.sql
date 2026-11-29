\set ON_ERROR_STOP on
\pset pager off

-- ==========================================
-- PRUEBAS DE CONSULTA
-- ==========================================

\echo ===== VISTA 1: GRADUADOS POR AREA =====

SELECT *
FROM public.vw_graduados_por_area
ORDER BY total_graduados DESC;


\echo ===== VISTA 2: EMPLEABILIDAD =====

SELECT *
FROM public.vw_empleabilidad_area
ORDER BY total DESC;


\echo ===== VISTA 3: OFERTAS VIGENTES =====

SELECT id_oferta, cargo, estado, fecha_cierre
FROM public.vw_ofertas_vigentes
ORDER BY id_oferta;


\echo ===== FUNCION 1: POSTULACIONES =====

SELECT
    id_oferta,
    cargo,
    public.fn_total_postulaciones(id_oferta)
        AS total_postulaciones
FROM public.oferta
ORDER BY id_oferta;


-- ==========================================
-- PRUEBAS CONTROLADAS
-- ==========================================

BEGIN;

SET LOCAL lock_timeout = '5s';

DO $$
DECLARE
    v_graduado integer;
    v_usuario integer;
    v_area varchar;
    v_habilidad integer;
    v_empresa integer;
    v_usuario_empresa integer;
    v_origen integer;
    v_oferta integer;
    v_fecha timestamp;
    v_total bigint;

BEGIN

    -- Seleccionar graduado activo de prueba.

    SELECT
        g.id_graduado,
        g.id_usuario,
        g.area_trabajo
    INTO STRICT
        v_graduado,
        v_usuario,
        v_area
    FROM public.graduado g
    JOIN public.usuario u
        ON u.id_usuario = g.id_usuario
    WHERE g.verificado
        AND g.consentimiento
        AND u.estado_cuenta
        AND TRIM(g.area_trabajo) <> ''
    ORDER BY g.id_graduado
    LIMIT 1;


    -- Seleccionar habilidad existente.

    SELECT id_habilidad
    INTO STRICT v_habilidad
    FROM public.habilidad
    ORDER BY id_habilidad
    LIMIT 1;


    -- Seleccionar oferta vigente.

    SELECT
        o.id_oferta,
        o.id_empresa,
        e.id_usuario
    INTO STRICT
        v_origen,
        v_empresa,
        v_usuario_empresa
    FROM public.vw_ofertas_vigentes o
    JOIN public.empresa e
        ON e.id_empresa = o.id_empresa
    ORDER BY o.id_oferta
    LIMIT 1;


    -- Crear una oferta exclusivamente de prueba.

    INSERT INTO public.oferta (
        id_empresa,
        cargo,
        area,
        ubicacion,
        descripcion_corta,
        descripcion,
        requisitos,
        rango_salarial,
        modalidad,
        clasificacion_oportunidad,
        fecha_publicacion,
        fecha_cierre,
        estado
    )
    SELECT
        id_empresa,
        'PRUEBA B10 - Oferta temporal',
        v_area,
        ubicacion,
        descripcion_corta,
        descripcion,
        requisitos,
        rango_salarial,
        modalidad,
        clasificacion_oportunidad,
        NOW() AT TIME ZONE 'UTC',
        (NOW() AT TIME ZONE 'UTC') + INTERVAL '2 days',
        'Publicada'
    FROM public.oferta
    WHERE id_oferta = v_origen
    RETURNING id_oferta INTO v_oferta;


    -- ======================================
    -- MATCHING POSITIVO
    -- ======================================

    INSERT INTO public.graduado_habilidad (
        id_graduado,
        id_habilidad
    )
    VALUES (
        v_graduado,
        v_habilidad
    )
    ON CONFLICT DO NOTHING;

    INSERT INTO public.oferta_habilidad (
        id_oferta,
        id_habilidad
    )
    VALUES (
        v_oferta,
        v_habilidad
    );

    IF NOT EXISTS (
        SELECT 1
        FROM public.fn_ofertas_afines(v_graduado)
        WHERE id_oferta = v_oferta
    ) THEN
        RAISE EXCEPTION 'Fallo el matching positivo';
    END IF;

    RAISE NOTICE 'CORRECTO: Matching positivo';


    -- ======================================
    -- MATCHING NEGATIVO
    -- ======================================

    DELETE FROM public.oferta_habilidad
    WHERE id_oferta = v_oferta
        AND id_habilidad = v_habilidad;

    IF EXISTS (
        SELECT 1
        FROM public.fn_ofertas_afines(v_graduado)
        WHERE id_oferta = v_oferta
    ) THEN
        RAISE EXCEPTION 'Fallo el matching negativo';
    END IF;

    RAISE NOTICE 'CORRECTO: Matching sin habilidad comun';

    INSERT INTO public.oferta_habilidad (
        id_oferta,
        id_habilidad
    )
    VALUES (v_oferta, v_habilidad);


    -- ======================================
    -- PROCEDIMIENTO: APROBACION EMPRESARIAL
    -- ======================================

    CALL public.sp_aprobar_empresa(
        v_empresa,
        false
    );

    IF NOT EXISTS (
        SELECT 1
        FROM public.empresa e
        JOIN public.usuario u
            ON u.id_usuario = e.id_usuario
        WHERE e.id_empresa = v_empresa
            AND NOT e.estado_aprobacion
            AND NOT u.estado_cuenta
    ) THEN
        RAISE EXCEPTION 'Fallo la desactivacion';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.vw_ofertas_vigentes
        WHERE id_oferta = v_oferta
    ) THEN
        RAISE EXCEPTION 'Oferta de empresa inactiva visible';
    END IF;

    RAISE NOTICE 'CORRECTO: Desactivacion empresarial';

    CALL public.sp_aprobar_empresa(
        v_empresa,
        true
    );

    IF NOT EXISTS (
        SELECT 1
        FROM public.empresa e
        JOIN public.usuario u
            ON u.id_usuario = e.id_usuario
        WHERE e.id_empresa = v_empresa
            AND e.estado_aprobacion
            AND u.estado_cuenta
    ) THEN
        RAISE EXCEPTION 'Fallo la activacion';
    END IF;

    RAISE NOTICE 'CORRECTO: Activacion empresarial';


    -- ======================================
    -- TRIGGER: OFERTA CERRADA
    -- ======================================

    UPDATE public.oferta
    SET estado = 'Cerrada'
    WHERE id_oferta = v_oferta;

    BEGIN

        INSERT INTO public.postulacion (
            id_graduado,
            id_oferta,
            fecha_postulacion,
            cv_enviado,
            estado
        )
        VALUES (
            v_graduado,
            v_oferta,
            NOW() AT TIME ZONE 'UTC',
            'prueba-b10.pdf',
            'Pendiente'
        );

        RAISE EXCEPTION
            'ERROR: Se permitio una postulacion cerrada';

    EXCEPTION
        WHEN check_violation THEN

            IF SQLERRM <>
                'No se puede postular a una oferta no disponible'
            THEN
                RAISE;
            END IF;

            RAISE NOTICE
                'CORRECTO: Postulacion a oferta cerrada bloqueada';

    END;


    -- ======================================
    -- TRIGGER: OFERTA VENCIDA
    -- ======================================

    UPDATE public.oferta
    SET estado = 'Publicada',
        fecha_cierre =
            (NOW() AT TIME ZONE 'UTC') - INTERVAL '1 day'
    WHERE id_oferta = v_oferta;

    BEGIN

        INSERT INTO public.postulacion (
            id_graduado,
            id_oferta,
            fecha_postulacion,
            cv_enviado,
            estado
        )
        VALUES (
            v_graduado,
            v_oferta,
            NOW() AT TIME ZONE 'UTC',
            'prueba-b10.pdf',
            'Pendiente'
        );

        RAISE EXCEPTION
            'ERROR: Se permitio una postulacion vencida';

    EXCEPTION
        WHEN check_violation THEN

            IF SQLERRM <>
                'No se puede postular a una oferta no disponible'
            THEN
                RAISE;
            END IF;

            RAISE NOTICE
                'CORRECTO: Postulacion a oferta vencida bloqueada';

    END;


    -- ======================================
    -- PROCEDIMIENTO: CIERRE DE OFERTAS
    -- ======================================

    CALL public.sp_cerrar_ofertas_vencidas();

    IF NOT EXISTS (
        SELECT 1
        FROM public.oferta
        WHERE id_oferta = v_oferta
            AND estado = 'Cerrada'
    ) THEN
        RAISE EXCEPTION 'Fallo el cierre de ofertas';
    END IF;

    RAISE NOTICE 'CORRECTO: Cierre de ofertas vencidas';


    -- ======================================
    -- POSTULACION VALIDA
    -- ======================================

    UPDATE public.oferta
    SET estado = 'Publicada',
        fecha_cierre =
            (NOW() AT TIME ZONE 'UTC') + INTERVAL '2 days'
    WHERE id_oferta = v_oferta;

    INSERT INTO public.postulacion (
        id_graduado,
        id_oferta,
        fecha_postulacion,
        cv_enviado,
        estado
    )
    VALUES (
        v_graduado,
        v_oferta,
        NOW() AT TIME ZONE 'UTC',
        'prueba-b10.pdf',
        'Pendiente'
    );

    SELECT public.fn_total_postulaciones(v_oferta)
    INTO v_total;

    IF v_total <> 1 THEN
        RAISE EXCEPTION 'Conteo de postulaciones incorrecto';
    END IF;

    RAISE NOTICE 'CORRECTO: Postulacion valida registrada';
    RAISE NOTICE 'CORRECTO: Total de postulaciones = %', v_total;


    -- ======================================
    -- PROCEDIMIENTO: NOTIFICACIONES
    -- ======================================

    INSERT INTO public.notificacion (
        id_usuario,
        tipo,
        mensaje,
        fecha,
        leida
    )
    VALUES (
        v_usuario,
        'Prueba B10',
        'Notificacion temporal de prueba',
        NOW() AT TIME ZONE 'UTC',
        false
    );

    SELECT COUNT(*)
    INTO v_total
    FROM public.notificacion
    WHERE id_usuario = v_usuario
        AND NOT leida;

    RAISE NOTICE 'Notificaciones pendientes antes: %', v_total;

    CALL public.sp_marcar_notificaciones_leidas(
        v_usuario
    );

    SELECT COUNT(*)
    INTO v_total
    FROM public.notificacion
    WHERE id_usuario = v_usuario
        AND NOT leida;

    IF v_total <> 0 THEN
        RAISE EXCEPTION 'Fallo el procedimiento de notificaciones';
    END IF;

    RAISE NOTICE 'Notificaciones pendientes despues: %', v_total;
    RAISE NOTICE 'CORRECTO: Procedimiento de notificaciones';


    -- ======================================
    -- TRIGGER: FECHA DEL PERFIL
    -- ======================================

    UPDATE public.graduado
    SET fecha_ultima_actualizacion = '2000-01-01'
    WHERE id_graduado = v_graduado
    RETURNING fecha_ultima_actualizacion
    INTO v_fecha;

    IF v_fecha IS NULL
        OR ABS(
            EXTRACT(EPOCH FROM (
                v_fecha -
                (clock_timestamp() AT TIME ZONE 'UTC')
            ))
        ) > 60
    THEN
        RAISE EXCEPTION 'Fallo el trigger de fecha';
    END IF;

    RAISE NOTICE 'CORRECTO: Fecha actualizada = %', v_fecha;

END;
$$;

ROLLBACK;

\echo ===== TODAS LAS PRUEBAS FINALIZADAS =====
