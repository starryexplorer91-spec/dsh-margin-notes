# Заметки на полях

[English](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/README.md) · [简体中文](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/README.zh.md) · [日本語](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/README.ja.md) · [Español](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/README.es.md) · [Français](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/README.fr.md) · [Deutsch](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/README.de.md) · [Português](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/README.pt.md) · **Русский**

Выделите строку в документе, файле с кодом или чате DeepSeek Harness (DSH) и **задайте вопрос прямо на месте**. Ответы привязаны к фрагменту.

![Выделяем «18 июня», спрашиваем «Верна ли дата?» и добавляем вопрос в подборку. В графике волонтёров агент находит другую дату — 19 июня.](https://raw.githubusercontent.com/starryexplorer91-spec/dsh-margin-notes/main/docs/review-flow.ru.png)

**18 или 19 июня?** Добавьте даты из объявления и графика в одну подборку. Над документом выберите **К отправке → Отправить подборку**. Агент укажет на расхождение, а не будет гадать.

*Снимки экрана DSH с вымышленным объявлением на китайском. Имена сеансов скрыты, шаги подписаны.*

## Установка

В DSH откройте **Плагины → Добавить плагин** и вставьте этот адрес в поле **Название пакета плагина**:

```text
https://github.com/starryexplorer91-spec/dsh-margin-notes
```

Нажмите **Установить**, затем **Включить сейчас**. По запросу на перезапуск полностью закройте DSH и откройте снова.

## Попробуйте в чате

1. Когда агент закончит отвечать, выделите предложение и нажмите **Комментировать**.
2. Спросите «Можете привести пример?» и нажмите **Отправить заметку**.
3. Откройте **Заметки** на верхней панели. Прочитайте ответ и выберите **Ответить** или **Отметить решённым**. В узком окне ищите значок входящих.

## Проверка документа

Откройте файл на панели справа и выделите текст. Нет кнопки **Комментировать**? Выберите режим **Заметки · Markdown** или **Заметки · Исходный текст**.

- У каждого фрагмента нажмите **В подборку**. Пока ничего не отправляется.
- Откройте **К отправке**, выберите получателя и нажмите **Отправить подборку**.
- Цитата во входящих ведёт к фрагменту в документе.

**Нужен только отзыв?** Выберите вариант **Временный рецензент**. Он не может менять файлы. Если нужны правки, выберите чат с правом записи и укажите имя файла.

Язык плагина совпадает с языком DSH. Если он не поддерживается, используется английский. Ваши материалы не переводятся.

[Руководство, конфиденциальность и решение проблем](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/docs/guide.ru.md)

## Проект

[История изменений](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/CHANGELOG.md) · [Участие в разработке](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/CONTRIBUTING.md) · [Сообщить о проблеме безопасности конфиденциально](https://github.com/starryexplorer91-spec/dsh-margin-notes/security/advisories/new)

Исходный код проекта распространяется по лицензии [0BSD](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/LICENSE). У встроенных зависимостей сохраняются свои [лицензии](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/NOTICE.md).
