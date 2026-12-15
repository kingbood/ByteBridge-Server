# ByteBridge Server

[Установка и обновление пилота 0.10.0](pilot/README.md)

[Калибровка и правила участия](docs/calibration.md)

[ТЗ и результаты приёмки MVP 0.9.1](docs/acceptance-091.md)

Здесь находятся исходники сервера пилота и инструменты сборки [демоверсии сайта](https://kingbood.github.io/ByteBridge/). GitHub Pages обслуживает статические файлы. Сервис пилота запускается отдельно и хранит данные в SQLite.

## Сборка и проверка

Понадобятся Node.js 24, npm и утилита zip. Выполните в корне проекта

```sh
npm ci
npm test
node pilot/package.mjs
node pilot/check.mjs
```

[Инструкция по запуску](pilot/README.md) описывает работу с ByteBridge-Pilot.zip и [тестером для Windows](https://github.com/kingbood/ByteBridge-Tester). Для сборки статической версии используйте `npm run pages`.

## Публикация

В [репозиторий сайта](https://github.com/kingbood/ByteBridge) попадают только готовые файлы. Все три репозитория общедоступны. Храните ключи подписи, пользовательские данные и резервные копии вне репозиториев и каталога публикации.
