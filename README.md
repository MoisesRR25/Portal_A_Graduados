# Portal de Seguimiento a Graduados y Bolsa de Trabajo

Universidad de El Salvador
Facultad Multidisciplinaria Oriental
Ingenieria de Sistemas Informaticos

## Descripcion

Sistema de seguimiento de graduados y vinculacion laboral
con tres roles: graduado, empresa y administrador de la Escuela.

## Tecnologias

- Angular 22
- TypeScript
- ASP.NET Core 10
- Entity Framework Core
- PostgreSQL 18
- Docker Compose
- JWT
- Mailpit

## Organizacion del proyecto

- frontend/: interfaz Angular.
- backend/: API REST, entidades y migraciones.
- infra/: infraestructura Docker y scripts de inicio.
- database/: scripts SQL y pruebas de base de datos.
- docs/: documentacion del proyecto.

## Requisitos

- Git.
- Docker Desktop con Docker Compose.
- Node.js 26.9.0.
- npm.
- PowerShell 7.

El SDK de .NET 10 es opcional cuando se utiliza Docker.

## 1. Descargar el proyecto

    git clone https://github.com/MoisesRR25/Portal_A_Graduados.git
    cd Portal_A_Graduados

## 2. Configurar las variables de entorno

Desde la raiz del proyecto:

    Copy-Item infra/.env.example infra/.env
    notepad infra/.env

Completar todas las contrasenas y la clave JWT.
Utilizar contrasenas diferentes y seguras.

Para generar una clave JWT:

    [Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))

Copiar el resultado en JWT_KEY.

La contrasena del administrador debe contener
entre 12 y 128 caracteres.

Nunca publicar el archivo infra/.env.

No reemplazar el archivo .env si ya existe
una instalacion configurada.

## 3. Iniciar Docker, API y PostgreSQL

Abrir Docker Desktop.

Desde la raiz del proyecto:

    cd infra
    docker compose -p infra up -d --build postgres mailpit api
    docker compose -p infra ps

La API aplica automaticamente las migraciones.

En una base nueva se crea el administrador
inicial configurado en el archivo .env.

## 4. Comprobar la conexion

    Invoke-RestMethod http://localhost:8080/health/database

La respuesta debe indicar una conexion exitosa
con PostgreSQL.

## 5. Iniciar Angular

Abrir otra terminal desde la raiz del proyecto:

    cd frontend
    npm ci
    npm start

Abrir en el navegador:

http://localhost:4200

## 6. Acceso desde el celular

Detener cualquier servidor Angular anterior.

Desde la raiz del proyecto:

    pwsh -ExecutionPolicy Bypass -File infra/iniciar-frontend.ps1 -Lan

El script detecta la direccion IPv4 de la red Wi-Fi
y muestra el enlace para acceder desde el celular.

Si no detecta la direccion automaticamente:

    ipconfig

Ejecutar el script proporcionando la IPv4 correspondiente:

    pwsh -ExecutionPolicy Bypass -File infra/iniciar-frontend.ps1 -Lan -Ip 192.168.1.100

La direccion anterior es solamente un ejemplo.

Ambos dispositivos deben estar conectados
a la misma red privada de confianza.

La red debe permitir comunicacion entre dispositivos.

El script restaura la configuracion original de Angular
cuando finaliza normalmente.

## 7. Servicios locales

| Servicio | Direccion |
| --- | --- |
| Angular | http://localhost:4200 |
| API REST | http://localhost:8080 |
| PostgreSQL | localhost:5438 |
| Mailpit | http://localhost:8025 |
| PgAdmin opcional | http://localhost:5050 |

Para iniciar PgAdmin desde infra:

    docker compose -p infra up -d pgadmin

## 8. Funcionalidades principales

### Graduado

- Registro y verificacion de correo.
- Activacion de cuenta.
- Gestion del perfil profesional.
- Experiencia laboral y proyectos.
- Gestion de habilidades.
- Busqueda de ofertas laborales.
- Filtros de oportunidades.
- Postulaciones.
- Carga de curriculum.
- Historial de postulaciones.
- Notificaciones.
- Reportes de ofertas.

### Empresa

- Registro y aprobacion de cuenta.
- Publicacion de ofertas laborales.
- Edicion y cierre de ofertas.
- Gestion de candidatos.
- Busqueda de perfiles profesionales.
- Consulta autorizada de curriculum.
- Notificaciones.

### Administrador

- Panel de estadisticas.
- Aprobacion de graduados y empresas.
- Revision de ofertas laborales.
- Historial de aprobaciones.
- Gestion de reportes.
- Carga masiva de graduados mediante Excel.
- Gestion de administradores secundarios.
- Notificaciones.

## 9. Base de datos

PostgreSQL 18 con Entity Framework Core.

Incluye:

- Tablas relacionales.
- Llaves primarias y foraneas.
- Restricciones de integridad.
- Indices.
- Migraciones.
- Vistas.
- Funciones.
- Procedimientos almacenados.
- Triggers.
- Transacciones.

Los scripts SQL complementarios se encuentran
en database/sql.

Los scripts de pruebas masivas deben ejecutarse
solamente en una base de datos de pruebas.

## 10. Compilar Angular

Desde frontend:

    npm run build

La carpeta dist contiene los archivos compilados.

La compilacion no sustituye la configuracion
de un servidor de produccion.

## 11. Detener el proyecto

Detener Angular con Ctrl+C.

Desde infra:

    docker compose -p infra stop

Los volumenes de Docker conservan los datos.

No ejecutar docker compose down -v si se desea
conservar la informacion almacenada.

## 12. Limitaciones de la entrega

- La configuracion corresponde a un entorno local.
- Mailpit simula el envio de correo electronico.
- La demostracion local utiliza HTTP.
- Se recomienda utilizar datos ficticios.
- El acceso desde celular depende de la red.
- Quedan pendientes pruebas formales de rendimiento,
  disponibilidad y seguridad para produccion.
- Un despliegue publico requiere HTTPS, correo real
  y una configuracion segura de infraestructura.

Los datos locales de PostgreSQL no se incluyen
en GitHub. Una instalacion nueva comienza con
su propia base de datos.

## Institucion

Universidad de El Salvador.
Facultad Multidisciplinaria Oriental.
Ingenieria de Sistemas Informaticos.

Proyecto academico de Base de Datos II.