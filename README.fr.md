# Notes en marge

[English](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/README.md) · [简体中文](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/README.zh.md) · [日本語](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/README.ja.md) · [Español](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/README.es.md) · **Français** · [Deutsch](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/README.de.md) · [Português](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/README.pt.md) · [Русский](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/README.ru.md)

Sélectionnez une ligne dans un document, un fichier de code ou une conversation de DeepSeek Harness (DSH) et **posez votre question sur place**. Chaque réponse reste associée au passage concerné.

![Sélectionnez le 18 juin, demandez « Cette date est-elle correcte ? » et ajoutez la question à une relecture. L’agent trouve le 19 juin sur le planning des bénévoles.](https://raw.githubusercontent.com/starryexplorer91-spec/dsh-margin-notes/main/docs/review-flow.fr.png)

**Le 18 ou le 19 juin ?** Ajoutez la date de l’annonce et celle du planning à la même relecture. Au-dessus du document, cliquez sur **À envoyer → Envoyer la relecture**. L’agent signale la divergence au lieu de deviner la bonne date.

*Captures d’écran réelles de DSH illustrant une annonce fictive en chinois. Les noms des sessions sont masqués et les étapes sont annotées.*

## Installation

Dans DSH, ouvrez **Plugins → Ajouter un plugin** et collez cette adresse dans le champ **Nom du package du plugin** :

```text
https://github.com/starryexplorer91-spec/dsh-margin-notes
```

Cliquez sur **Installer**, puis sur **Activer maintenant**. Si un redémarrage est demandé, quittez complètement DSH et relancez-le.

## Essai dans une conversation

1. Une fois la réponse de l’agent terminée, sélectionnez une phrase et cliquez sur **Commenter**.
2. Demandez « Pouvez-vous me donner un exemple ? » et cliquez sur **Envoyer la note**.
3. Ouvrez **Notes** dans la barre supérieure pour lire la réponse. Cliquez sur **Répondre** pour poursuivre la discussion ou sur **Résoudre** pour la clore. Sur un petit écran, cherchez l’icône de la boîte de réception.

## Faire relire un document

Ouvrez un fichier dans le volet de droite et sélectionnez du texte. Si **Commenter** n’apparaît pas, choisissez **Notes · Markdown** ou **Notes · Source** dans le menu de l’aperçu.

- Pour chaque passage, cliquez sur **Ajouter à la relecture**. Rien n’est encore envoyé.
- Ouvrez **À envoyer**, choisissez un destinataire et cliquez sur **Envoyer la relecture**.
- Dans la boîte de réception, cliquez sur une citation pour revenir au passage dans le document.

**Vous souhaitez simplement un avis ?** Choisissez **Relecteur temporaire**. Il ne peut pas modifier les fichiers. Pour demander des modifications, choisissez une conversation qui dispose de droits d’écriture et précisez le nom du fichier.

Le plugin reprend la langue de DSH et utilise l’anglais si cette langue n’est pas prise en charge. Il ne traduit pas votre contenu.

[Utilisation, confidentialité et dépannage](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/docs/guide.fr.md)

## Projet

[Nouveautés](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/CHANGELOG.md) · [Contribuer](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/CONTRIBUTING.md) · [Signaler un problème de sécurité en privé](https://github.com/starryexplorer91-spec/dsh-margin-notes/security/advisories/new)

Le code original est sous licence [0BSD](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/LICENSE). Les dépendances intégrées conservent leurs [licences](https://github.com/starryexplorer91-spec/dsh-margin-notes/blob/main/NOTICE.md).
