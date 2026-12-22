# Activar el equipo compartido y los avisos por correo

Se hace una sola vez, desde un computador, y toma unos 20 minutos. Usa dos servicios con plan gratis: **Supabase** (cuentas, historial y fotos) y **Brevo** (correos). Los nombres de los menús pueden cambiar un poco.

## 1. Crear el servidor en Supabase

1. Entra a https://supabase.com/dashboard y elige **Continue with GitHub**.
2. Pulsa **New project**. Ponle un nombre, crea una contraseña para la base de datos y guárdala. En región, elige **São Paulo** si aparece.
3. Abre **SQL Editor**, pega todo el contenido de [`instalar.sql`](instalar.sql) y pulsa **Run**. Si pide confirmar, acepta.
4. Abajo aparece el **código para unirse**. Guárdalo: la primera persona que lo use en la app administra el equipo, así que úsalo tú antes de compartirlo.
5. Abre **Authentication > Sign In / Providers > Email** y desactiva **Confirm email**. Sin esto, las cuentas nuevas esperan un correo que Supabase gratis no envía a personas de fuera.

## 2. Conectar la app

En Supabase, pulsa **Connect** o abre **Settings > API Keys** y copia dos datos:

- la dirección del proyecto, parecida a `https://abcdefgh.supabase.co`
- la clave **publishable**, que empieza con `sb_publishable_`

Van en `config.js`. Los dos son públicos y pueden estar en GitHub. La clave que empieza con `sb_secret_` **no**: no la copies en ningún archivo ni la envíes a nadie.

## 3. Activar los correos en Brevo

1. Crea una cuenta en https://www.brevo.com y confirma tu correo. Ese correo queda como remitente en **Senders**.
2. En **SMTP & API > API Keys**, crea una clave. Empieza con `xkeysib-`.
3. En **Security > Authorized IPs**, deja desactivado el bloqueo de direcciones desconocidas para las claves de API. La dirección del servidor de Supabase puede cambiar y Brevo rechazaría los avisos.
4. En Supabase, abre **SQL Editor**, crea una consulta nueva, escribe esto con tus datos y pulsa **Run**:

   ```sql
   select privado.configurar_correo('xkeysib-TU-CLAVE', 'tu-correo@ejemplo.com');
   ```

5. Te debe llegar un correo de prueba. Mira también en spam. Después borra esa consulta, porque contiene la clave. La clave queda cifrada en el servidor.

## 4. Invitar al equipo

En la app, abre **Equipo > Crear cuenta** y usa tu código. Después comparte el código con las demás personas. Cada una elige si recibe avisos.

## Cuándo llega un correo

- Cuando una pieza **pasa** a alerta crítica o supera su límite. Si la vuelves a medir y sigue igual, no se repite.
- Si mediste sin señal, el correo sale cuando el teléfono recupera la conexión y la app está abierta.
- Las inspecciones antiguas que pases al equipo no envían correos.

## Límites del plan gratis

- **Supabase:** 500 MB de datos y 1 GB de fotos. Si nadie usa la app durante una semana, el proyecto se pausa y hay que reactivarlo desde el panel. El plan pagado (desde 25 USD al mes) no se pausa. [Precios](https://supabase.com/pricing).
- **Brevo:** 300 correos al día. Cada persona avisada cuenta como uno. [Detalle](https://www.brevo.com/features/email-api/).
- Con un remitente de Gmail, Brevo cambia la dirección visible y el aviso puede caer en spam. Márcalo como «no es spam». Con un dominio propio se evita. [Explicación de Brevo](https://help.brevo.com/hc/en-us/articles/14925263522578).

## Opcional: recuperar contraseñas

1. En Supabase, **Authentication > Emails > SMTP Settings**, activa el SMTP propio con los datos de **SMTP & API > SMTP** de Brevo.
2. En **Authentication > URL Configuration**, pon la dirección de la app en **Site URL** y en **Redirect URLs**.
3. En `config.js`, cambia `recuperar` a `true`.

## Si un aviso no llega

En **SQL Editor**:

```sql
select creado, estado, intentos, detalle, mensaje->>'subject' as asunto from privado.avisos order by id desc limit 10;
select id, status_code, error_msg, content from net._http_response order by id desc limit 10;
```

`401` suele ser la clave o el bloqueo de direcciones de Brevo. `400` suele ser un remitente sin confirmar.
