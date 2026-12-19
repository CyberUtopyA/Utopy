// Optional startup wrapper for hosts that request a CommonJS entry point.
// CloudLinux may launch Passenger from nodevenv rather than the application root.
process.chdir(__dirname);
import('./server/booking/deployment.mjs').then(({start})=>start()).catch(error=>{
 const code=String(error?.code||'').match(/^[A-Z][A-Z0-9_]{1,79}$/)?.[0]||String(error?.message||'').match(/^([A-Z][A-Z0-9_]{1,79})(?=:|$)/)?.[1]||'STARTUP_ERROR';
 console.error('[UTOPY startup] '+code+' ('+String(error?.name||'Error').replace(/[^A-Za-z]/g,'').slice(0,40)+'). No se pudo iniciar el servidor.');
 process.exitCode=1;
});
