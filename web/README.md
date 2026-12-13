# La Meva Ruta: web profesional y portal del participante

Funciona con una API simulada: datos sintéticos y en memoria. Al parar el servidor se pierden los cambios.

| Web | Dirección | Para quién |
|---|---|---|
| Profesional | `/` | Coordinación, responsables de sección, profesionales y dirección |
| Portal | `/pacient` | Participantes y familiares, pensada para el móvil |

## Arrancar

Hace falta Node 24. Para que el motor de optimización (OR-Tools CP-SAT) calcule alternativas en directo, hace falta también Python 3.12 con las dependencias de `backend/requirements.txt`:

```bash
# Desde la raíz del repositorio (una sola vez, para activar el motor)
python -m venv .venv
.venv/bin/pip install -r backend/requirements.txt   # En Windows: .venv\Scripts\pip install -r backend\requirements.txt

# Desde web/
npm install
npm run demo
```

`npm run demo` levanta automáticamente el motor Python en `http://127.0.0.1:8001` si encuentra `.venv` (o usa `ENGINE_URL` si ya está en marcha) y muestra `Motor: en marxa`. Si no hay Python instalado o el motor se detiene, la demo sigue funcionando con las alternativas preparadas (`Motor: no disponible, es faran servir les alternatives preparades`).

Al acabar escribe las direcciones para el ordenador y para el móvil. Para usar otro puerto: `PORT=5201 npm run demo`, o en PowerShell `$env:PORT=5201; npm run demo`.

- **`npm run demo`:** un solo servidor para todos los aparatos. Lo que cambia en uno sale en los demás en unos 2 segundos. Es el de la presentación.
- **`npm run dev`:** para programar. Cada pestaña tiene sus propios datos: no sirve para probar el móvil con el ordenador.

Para entrar:

- **Web profesional** (`/entrar`): se elige Direcció, Responsable Metge, Coordinació o Neurologia 1. La identificación es simulada: vale cualquier correo, una contraseña de 8 caracteres o más y 6 cifras como código.
- **Portal** (`/pacient`): hay botones de demostración para P001, su hija y P002. Con el código se puede entrar como cualquiera de los 10 participantes del estudio.
- **Preparar la demo:** en `/entrar`, bajo los logotipos, «Restablir les dades de la demo» y «Afegir un cas sense solució» (E05).

En el ordenador, abre `http://127.0.0.1:5200/`. Evita `localhost`: si hay otro programa escuchando en ese puerto, puede responder él.

## La red

El móvil y el ordenador tienen que verse. La wifi de un evento o `eduroam` a menudo no lo permiten.

1. **Plan A: la red del portátil.** En Windows, Configuración, Red e Internet, «Zona con cobertura inalámbrica móvil». Conecta el móvil y abre la dirección que empieza por `192.168.137.1`.
2. **Si no conecta:** la primera vez, Windows pregunta si Node puede usar la red. Hay que permitirlo también en redes públicas.
3. **Si tampoco:** comparte la conexión desde el móvil, conecta el portátil y vuelve a arrancar la demo para ver la dirección nueva.
4. **Plan B: sin móvil.** Dos ventanas en el mismo ordenador: `http://127.0.0.1:5200/` y `http://127.0.0.1:5200/pacient`, esta última estrecha. Para enseñar también al familiar, abre una tercera en modo incógnito: cada navegador guarda una sola sesión del portal.

## Ensayo

El guion de la presentación, con capturas y tiempos, está en [Documentacio/Guion-demo.pdf](../Documentacio/Guion-demo.pdf). Antes de empezar, restablece los datos en `/entrar`. El móvil sigue con la sesión abierta.

1. **E10.** En el portal, P001: Visites, 11 de març, «No puc venir», «Canviar el dia», un motivo, dilluns y dimarts, y enviar.
2. En el ordenador, los avisos de la cabecera suben solos y la petición sale en Imprevistos. El motor ya ha calculado las alternativas.
3. **E01.** Imprevistos, la avería de la RM: se comparan las tres alternativas, se escribe un motivo y se aprueba. El portal de P001, P003 y P004 avisa de la nueva hora.
4. P001 pulsa «Confirmo que vindré» y su cita se pone en verde en la agenda del equipo.
5. Si se aprueba otra cosa antes, E01 pedirá «Tornar a calcular»: las alternativas son para la agenda que había. Tarda alrededor de un segundo.
6. **Consulta.** En Xat, «Preguntes freqüents», «Puc prendre la pastilla abans?». No contesta: se envía al equipo. En el ordenador, la campana lleva a la ficha. La respuesta llega al móvil.
7. **Familiar.** P001, en su menú, Família: activa «Confirmar les cites i demanar canvis». En la sesión de la hija aparece el botón.

## Comprobar

```bash
npm test
npm run lint
npx tsc -b
npm run build
```

No ejecutes `npm run build` ni `npm run dev` para la presentación: `build` sustituye los ficheros que sirve la demo. Si lo has hecho, vuelve a arrancar `npm run demo`.

Los datos de la agenda salen del motor. Cómo volver a generarlos: `scripts/generate-agenda.py`.

## Más

- [REQUISITOS.md](REQUISITOS.md): dónde está cada requisito y qué falta.
- [CONTRATO-CAMBIOS.md](CONTRATO-CAMBIOS.md): cambios en la API, para acordar con backend y motor.
