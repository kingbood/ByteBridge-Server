# Услуги маркетплейса

К маршрутам подписок добавлены POST `services`, `boost`, `schedule`, `keep`, `feed`, `events` и `listingstats`. Используется действующая сессия сайта. Подробные поля и ограничения приведены в [описании услуг](promotion-service.md), [лимитах](listing-limits.md) и [аналитике](promoted-feed.md). При выключенной расширенной аналитике сохраняются итоги и поднятия. Для объявлений с историей продвижения отчёт остаётся доступен полностью. Публичный ответ `status` передаёт цены в копейках, `durations` в часах и `annualSavings` по тарифам. В `me` добавлены `offers`, `media`, `usage.listings` и `services`.

# Контракты подписок

Все операции ниже используют `POST /v1/subscriptions/<метод>` и JSON-объект. Чтение без параметров принимает `{}`. Цены в целых копейках, даты в миллисекундах Unix, отсутствующий конечный срок обозначен `null`. Ответ успеха — HTTP 200 и JSON. Ошибка содержит `error`. Неверные параметры дают 400, отсутствие сессии 401, отказ в доступе 403, неизвестный объект 404, устаревшие изменения и превышение лимитов 409, слишком большой запрос 413, превышение частоты 429. Не повторяйте изменяющий запрос вслепую при потере ответа.

## Сайт

Браузер отправляет запрос с того же Origin. Для личных данных используется сессия пилота в HttpOnly cookie с SameSite=Strict. Регистрация, вход, выход и восстановление остаются в `/auth/*`. Порядок регистрации запрашивается через `GET /registration`. Подтверждённая регистрация и назначение привилегий фиксируются одной транзакцией.

| Метод | Поля запроса | Поля ответа |
|---|---|---|
| `status`, `plans` | Нет, публичный доступ | mode, registration, registrationEnabled, capacity, used, remaining, founderMax, founders, founderRemaining, days, founderDiscount, autoPro, founderOpen, features, revision, plans или null, prices, payments=false |
| `apply` | contact, необязательный note. Публичный доступ | ok, waiting. Занятое место появится только после подтверждения |
| `me` | Нет | actor, plan, tier, state, startsAt, endsAt, billingStart, billingEnd, beta, founder, features, experimental, optout, revision, devices, usage, plans, offers, businessApplication, feedback |
| `features` | Нет | Назначение, действующий тариф, revision, features и experimental |
| `usage` | Нет | startsAt, endsAt, bumps, promotions, devices, listings. Для счётчиков возвращаются used и limit. Лимит объявлений null при выключенном контроле |
| `activate` | deviceId, label | devices. Превышение лимита возвращает конфликт |
| `deactivate` | targetId | ok. Отзываются токен и активация в пределах аккаунта |
| `optout` | optout, логическое значение | ok. При true выключаются эксперименты |
| `confirm` | userCode | ok. Браузер подтверждает связь с тестером |
| `quote` | tier, period равный month или year, необязательный code | tier, period, base, discount, total, currency. Без покупки |
| `redeem` | code | tier, discount, expiresAt. Код учитывается один раз на аккаунт |
| `cancel` | Нет | Состояние отмены до конца срока |
| `feedback` | kind равный idea или bug, text, необязательные report и consent=true | ok. JSON-вложение до 96 КиБ. Вложения исключены из общей ленты |

Список прав вычисляет сервер. `me.offers.PRO` и `me.offers.BUSINESS` содержат month, year и discount для текущего аккаунта. `offer` сохраняет совместимость с первым вариантом PRO. `founder` содержит number, joinedAt и discount либо null. `plan` отражает последнее назначение, `tier` определяет права в данный момент. Поля клиента с ценой, квотой или ролью права не дают.

## Windows

Нативные методы принимают запрос без браузерного Origin. Установка задаётся `deviceId` из 32 строчных шестнадцатеричных символов. На выдачу и проверку кодов действуют ограничения частоты.

1. `pair` принимает deviceId и label. Поля ответа userCode, deviceCode, expiresAt. Открыть `/#bb-device/<userCode>` на сайте сервера и дождаться явного подтверждения в аккаунте. Не передавать браузеру секрет deviceCode.
2. `poll` принимает deviceId и deviceCode. До подтверждения возвращается pending=true. Оба кода действуют пять минут. После подтверждения ответ token, proof, devices можно получить однократно. Первое устройство активируется при наличии свободного места.
3. `sync` с заголовком `Authorization: Bearer <token>` принимает deviceId, для активации также activate=true и label. Сессия привязана к установке на 30 дней. Ответ proof, devices. Запрос от другого устройства отклоняется.
4. `deactivate` с Bearer принимает deviceId и targetId, возвращает devices. `logout` с Bearer принимает deviceId и отзывает токен. Для освобождения места используется отключение устройства.
5. `proof.payload` — base64url исходных байтов JSON, `proof.signature` — base64url подписи ES256 в формате IEEE P1363. Сначала проверить точные байты, затем версию v=1, aud=ByteBridge.Tester, actor, deviceId, issuedAt, expiresAt, revision, tier, state, activated и массивы features и experimental. Документ также содержит displayName, endsAt, founder и beta. Приватный ключ хранится только на сервере.

## Администрирование

`POST /v1/subscriptions/admin` требует сессию владельца или делегированного администратора. Общие поля action, а для операций над аккаунтом target и params. Права и доступ к изменениям проверяются на сервере. Делегирование доступно только владельцу.

| action | Вход | Результат |
|---|---|---|
| view | query и target необязательны | users, person, stats, beta, founders, requests, promos, feedback, timeline, metrics, monthly, config, flags, revision, revisions, history, presets, schedule |
| preview | revision, один из mode, config, preset, restore. Необязательный at | config, changed, changedValues, affected, confirmation |
| applyConfig | Тот же запрос и confirm=true, confirmation из предпросмотра | revision. Для будущей даты текущая версия пока не меняется |
| savePreset | name, config | Сохраняет независимую копию под свободным именем |
| cancelSchedule | id | Отменяет ожидающее изменение |
| delegate | target, enabled | Назначает права существующему администратору либо отзывает их |
| invite | kind из participant, test, bot, technical | invite, показывается один раз |
| approve, reject | id заявки | Разовый код или отклонение |
| admit | target | Допуск существующего аккаунта |
| grant, trial | target, params с tier и одним из days, endsAt, lifetime=true. Бессрочный срок только для grant | Новое назначение |
| extend | target, params.days | Продление или восстановление после истечения |
| cancel, suspend, resume, revoke | target | Новое состояние |
| personalDiscount | target, params.discount | Постоянная персональная скидка на PRO |
| founderGrant, founderRevoke, founderRestore | target. Для отзыва и восстановления params.reason | Назначение или изменение статуса с сохранением номера |
| deactivate | target, params.id | Устройство отключается, сессия отзывается |
| promoCreate, promoDisable | params.code. При создании также tier, discount, expiresAt, maxUses | Список промокодов |
| report, moderate | id сообщения. Для модерации status и reply | Вложение только по отдельному запросу или сохранённое изменение |
| merge | id повтора, original главной идеи или null для отмены | Общий статус и ответ без передачи вложений |
| costs | params с month в формате YYYY-MM, version и costs с server, storage, domain, signing, services, other | Сумма и новая версия текущего месяца UTC |

Для режима используйте closed, public, release или custom. Запрос произвольной конфигурации переводит режим в custom. Условие флага содержит mode, audience, users, percent и experimental. Перечень ключей и их действие описаны в [руководстве](subscriptions-admin.md). Закрытые модули блокируются при вычислении прав независимо от режима. Для применения проверяются актуальные полномочия, версия конфигурации и рассчитанный предпросмотр. Смена настроек не инициирует денежных операций.
