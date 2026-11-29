BEGIN;

INSERT INTO public.habilidad (
    nombre_habilidad,
    categoria
)
SELECT datos.nombre, datos.categoria
FROM (VALUES
    ('Angular', 'Frontend'),
    ('React', 'Frontend'),
    ('Vue.js', 'Frontend'),
    ('HTML', 'Frontend'),
    ('CSS', 'Frontend'),
    ('JavaScript', 'Frontend'),
    ('TypeScript', 'Frontend'),

    ('C#', 'Backend'),
    ('.NET', 'Backend'),
    ('ASP.NET Core', 'Backend'),
    ('Java', 'Backend'),
    ('Python', 'Backend'),
    ('PHP', 'Backend'),
    ('Node.js', 'Backend'),
    ('Spring Boot', 'Backend'),
    ('Laravel', 'Backend'),

    ('SQL', 'Bases de datos'),
    ('PostgreSQL', 'Bases de datos'),
    ('MySQL', 'Bases de datos'),
    ('SQL Server', 'Bases de datos'),
    ('MongoDB', 'Bases de datos'),

    ('Docker', 'Infraestructura'),
    ('Linux', 'Infraestructura'),
    ('Windows Server', 'Infraestructura'),
    ('Redes', 'Infraestructura'),
    ('Kubernetes', 'Infraestructura'),

    ('Excel', 'Analisis de datos'),
    ('Power BI', 'Analisis de datos'),
    ('Pandas', 'Analisis de datos'),

    ('Git', 'Herramientas'),
    ('GitHub', 'Herramientas'),
    ('Scrum', 'Metodologias'),
    ('Figma', 'Diseno'),
    ('UX/UI', 'Diseno'),
    ('Pruebas de software', 'Calidad'),
    ('Soporte tecnico', 'Soporte'),
    ('Ciberseguridad', 'Seguridad'),
    ('API REST', 'Backend'),
    ('Ingles', 'Idiomas'),
    ('Comunicacion', 'Habilidades blandas')

) AS datos(nombre, categoria)

WHERE NOT EXISTS (
    SELECT 1
    FROM public.habilidad h
    WHERE LOWER(TRIM(h.nombre_habilidad))
        = LOWER(TRIM(datos.nombre))
)

ON CONFLICT DO NOTHING;

COMMIT;

SELECT COUNT(*) AS total_habilidades
FROM public.habilidad;
