// Conexión con el servidor del equipo (Supabase). Vacío: la app funciona sola, sin equipo ni avisos.
// Estos dos valores son públicos por diseño: los permisos los controla servidor/instalar.sql.
// Nunca pongas aquí una clave que empiece con sb_secret_ ni la clave de Brevo.
window.EQUIPO_CONFIG = {
  url: '',            // https://xxxxxxxx.supabase.co
  clave: '',          // sb_publishable_...
  recuperar: false    // true cuando Supabase envíe correos por Brevo (paso opcional de servidor/GUIA.md)
};
