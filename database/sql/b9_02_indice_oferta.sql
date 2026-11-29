BEGIN;

CREATE INDEX IF NOT EXISTS ix_oferta_estado_area_fecha
    ON public.oferta (
        estado,
        lower(area),
        fecha_publicacion DESC,
        id_oferta DESC
    );

ANALYZE public.oferta;

COMMIT;
