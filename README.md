# Mein VTuber

Ein geriggter 2D-VTuber mit eigenem Windows-Programm. Der Mund folgt dem Mikrofon, Kopf und Augen auf Wunsch der Webcam.

![Die Figur, fröhlich](extras/PNG-Tuber/froh_mund-auf_augen-zu.png)

## Herunterladen

Den Installer `Mein-VTuber-Setup.exe` gibt es unter [Releases](https://github.com/Nexora670/mein-vtuber/releases). Das Programm ist nicht signiert, darum warnt Windows eventuell: „Weitere Informationen“, dann „Trotzdem ausführen“.

## In OBS einfügen

1. Im Programm „OBS-Adresse kopieren“ klicken.
2. In OBS eine neue Quelle vom Typ „Browser“ anlegen und die Adresse bei URL einfügen.
3. Das Programm beim Streamen offen lassen. Der Hintergrund ist durchsichtig.

## Tasten

| Taste | Wirkung |
|---|---|
| `1` bis `7` | Neutral, Froh, Staunen, Sauer, Traurig, Zwinkern, Verlegen |
| `W` | Winken |
| `E` | Ohren zucken |
| `H` | Menü aus- und einblenden |
| `Strg+Umschalt+F1` bis `F9` | dasselbe im Spiel (im Menü einschalten): Ausdrücke, Winken, Ohren |

## Datenschutz

Mikrofon und Webcam werden nur auf dem eigenen PC ausgewertet, Ton und Bild werden nicht hochgeladen.

## Ordner

- `app`: das Programm. `index.html` läuft auch direkt in Chrome.
- `extras`: PNG-Tuber-Bilder, PSD-Ebenen, Anleitung und Vorschauvideo.
- `bauen`: erzeugt den Windows-Installer.

Selbst bauen: in `bauen` erst `npm ci`, dann `npm run paket` und `makensis setup.nsi`. Ein Tag wie `v1.0.1` baut und testet den Installer auf GitHub und legt das Release an.

## Fremde Software

[Electron](https://github.com/electron/electron) (MIT) und [MediaPipe](https://github.com/google-ai-edge/mediapipe) (Apache 2.0, siehe `app/LICENSE-MediaPipe.txt`).
