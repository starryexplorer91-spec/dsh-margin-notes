# Guide de Notes en marge

[English](guide.md) · [简体中文](guide.zh.md) · [日本語](guide.ja.md) · [Español](guide.es.md) · **Français** · [Deutsch](guide.de.md) · [Português](guide.pt.md) · [Русский](guide.ru.md)

[Retour à l’installation et à la prise en main](../README.fr.md)

## Questions fréquentes

### Comment installer le plugin si GitHub est inaccessible ?

Sur un appareil qui a accès à GitHub, [téléchargez l’archive ZIP](https://github.com/starryexplorer91-spec/dsh-margin-notes/archive/refs/heads/main.zip), puis copiez-la sur l’ordinateur où vous utilisez DSH.

Décompressez l’archive et placez le dossier `dsh-margin-notes-main` à un emplacement permanent. Dans **Plugins → Ajouter un plugin**, saisissez le chemin complet de ce dossier dans le champ **Nom du package du plugin**. Cliquez sur **Installer**, puis sur **Activer maintenant**. Ne saisissez pas le chemin de l’archive ZIP. Conservez le dossier après l’installation.

Si vous avez un paquet `.tgz`, décompressez-le et sélectionnez le dossier `package` qu’il contient. Aucune compilation n’est nécessaire dans les deux cas.

### Pourquoi l’option « Commenter » n’apparaît-elle pas après la sélection ?

- **Dans un document** : choisissez **Notes · Markdown** ou **Notes · Source** dans le menu de l’aperçu à droite, puis sélectionnez du texte dans le document. La sélection fonctionne dans les fichiers Markdown, les fichiers texte et les formats de code courants, mais pas directement dans les PDF, les documents Word ou les images.
- **Dans une conversation** : commencez par sélectionner du texte dans le corps d’un seul message. Vous pouvez sélectionner vos messages et les réponses terminées de l’agent, mais pas ses raisonnements, les résultats des outils ni les pièces jointes.
- **Si l’option manque aux deux endroits** : dans **Plugins**, vérifiez que **Notes en marge** est activé. Si DSH demande un redémarrage, actualiser la page ne suffit pas.

### Comment poser une question sur plusieurs messages à la fois ?

Dans la barre supérieure, cliquez sur **Notes → Sélectionner des messages**. Cochez les messages un par un ou cliquez sur **Début de la plage** puis sur **Fin de la plage**. Décochez ensuite les messages à exclure entre les deux. Pour ne transmettre qu’une phrase, cliquez sur **Développer** et sélectionnez la phrase.

Les messages sélectionnés forment un seul extrait sur lequel porte votre question. Si vous souhaitez une réponse distincte à chaque question, rédigez une note par passage et cliquez à chaque fois sur **Ajouter à la relecture**, puis envoyez les notes ensemble. Seules les notes d’un même document ou d’une même conversation peuvent être regroupées. Choisissez le destinataire de l’ensemble dans **À envoyer**.

### Où retrouver une note que j’ai fermée en cours de rédaction ?

Si vous fermez l’éditeur alors qu’il contient du texte, la note est enregistrée comme brouillon. Pour un document, les brouillons se trouvent au-dessus de l’aperçu. Pour une conversation, ouvrez **Notes** dans la barre supérieure et regardez en bas de la boîte de réception. Ni les brouillons ni les notes dans **À envoyer** n’ont encore été transmis à l’agent.

Les brouillons, les réponses et l’état de lecture sont conservés dans le navigateur actuel, sur cet appareil. Ils ne sont pas synchronisés entre appareils. Si vous changez de navigateur ou de port web, ou si vous effacez les données du site, vous risquez de ne plus retrouver votre historique.

### Je n’ai toujours pas de réponse. Dois-je renvoyer ma note ?

Consultez d’abord la conversation du destinataire. L’agent travaille peut-être encore ou a donné une réponse globale uniquement dans cette conversation. Revenez à la discussion et cliquez sur **Actualiser les réponses**. En cas d’envoi groupé, le plugin ne recopie pas une même réponse globale sous chaque question.

Si l’envoi a été interrompu, assurez-vous d’abord que le destinataire n’a rien reçu. Ouvrez ensuite **À envoyer** et cliquez sur **Révoquer le partage et restaurer les brouillons**. Le plugin ne renvoie rien automatiquement.

### Comment passer le relais à un autre agent ?

Supposons que le premier agent ait proposé de remplacer « porte ouest » par « porte sud ». Dans la discussion d’origine, cliquez sur **Répondre**, écrivez « Merci de modifier l’annonce de l’événement selon cette suggestion », puis choisissez une conversation qui dispose de droits d’écriture.

Cliquez sur **Vérifier le partage**, vérifiez le destinataire et les questions et réponses à joindre, puis cliquez sur **Confirmer l’envoi**. Si vous préférez ne pas joindre les échanges précédents, décochez **Inclure cette discussion** et précisez votre demande dans la nouvelle note. Changer d’agent ne transfère pas automatiquement toute la conversation.

### Le bouton « Résoudre » modifie-t-il le texte d’origine ?

Non. **Résoudre** indique simplement que vous avez terminé la discussion. Pour la reprendre, ouvrez **Résolues** et cliquez sur **Rouvrir**. Même si la discussion est résolue, vous recevrez une notification en cas de nouvelle réponse.

### Puis-je retrouver la phrase commentée si le texte a changé ?

Cliquez sur la citation dans la boîte de réception. Le plugin cherche d’abord la phrase d’origine. Si elle a changé et que Git suit le fichier, le plugin tente de retrouver la zone modifiée. L’ancienne note conserve le texte de l’époque. Pour discuter de la nouvelle version, sélectionnez de nouveau la phrase modifiée.

Développez **Différences Git** pour voir les lignes ajoutées ou supprimées autour de la phrase depuis le dernier commit. Ces différences incluent les modifications de tout le monde, indexées ou non. Elles ne permettent pas de savoir qui en est l’auteur. Le plugin n’initialise pas de dépôt, n’indexe aucune modification et ne crée aucun commit à votre place.

Cette option n’apparaît pas si aucune modification ne concerne le passage, si Git ne suit pas le fichier, si l’accès en lecture manque ou si la correspondance n’est pas fiable. Elle ne fonctionne qu’avec les dépôts Git locaux ordinaires accessibles en lecture dans la session actuelle. Elle est également désactivée si l’une des versions du fichier ou le relevé des différences dépasse 1 MiB.

## Que partagez-vous ?

**Avant l’envoi**, les brouillons restent en local. **Lors de l’envoi**, le plugin transmet au destinataire le texte sélectionné, les notes, le nom de la source, l’emplacement des passages et vos consignes de relecture. Il ne joint pas automatiquement le fichier entier, les paragraphes voisins, les autres brouillons ni les différences Git.

- **Agent habituel** : il conserve le contexte et les outils de sa session. La note détermine uniquement ce qui est joint à l’envoi, sans restreindre les autorisations existantes de l’agent.
- **Relecteur temporaire** : une nouvelle session en lecture seule s’ouvre. Le relecteur peut uniquement consulter les éléments soumis à la relecture et y répondre. Il ne peut ni ouvrir d’autres fichiers ni exécuter de commandes. La session n’est pas supprimée automatiquement.
- **Question complémentaire** : vous pouvez joindre les questions de cette discussion qui ont reçu une réponse, avec leurs réponses. Les autres questions du même envoi et les consignes de relecture précédentes ne sont pas jointes. Les anciens échanges servent uniquement de référence. Si leur partage a été révoqué ou a expiré, ils ne sont plus joints automatiquement. Cliquez sur **Aperçu** pour vérifier le texte exact avant l’envoi.

### Comment arrêter le partage ?

Ouvrez la relecture concernée et cliquez sur **Autres actions → Révoquer l’accès à la relecture**. Le destinataire ne pourra plus consulter les notes ni y répondre via le plugin. Cette révocation s’applique à toutes les notes du même envoi. L’autorisation est valable au maximum 30 jours.

La révocation ne retire pas les messages déjà reçus. Si vous avez ensuite partagé les mêmes échanges dans une autre relecture, révoquez aussi cet autre partage. Cliquer sur **Résoudre**, supprimer le fichier d’origine ou effacer les données du navigateur ne révoque pas le partage.

### Quelles sont les limites par envoi ?

| Contenu | Limite |
| --- | --- |
| Une relecture | 80 notes, environ 1.5 MiB au total |
| Une citation | 1 MiB |
| Une note ou les consignes de relecture | 6 000 unités de code UTF-16 pour chacune |
| Échanges joints à chaque question complémentaire | Les 32 derniers échanges complets, dans la limite de 128 KiB au total |

Les textes longs sont fournis à l’agent par sections. Pour une vérification section par section, demandez-le explicitement dans votre note et vérifiez le nombre de sections lues dans la discussion. Si vous dépassez les limites, faites plusieurs envois.

## Développement et tests

Ces étapes ne sont pas nécessaires pour une installation ordinaire. Le plugin utilise les interfaces de DSH 0.3.0-rc.2. Pour modifier le code source, vous aurez besoin de Node.js 22 ou d’une version ultérieure, ainsi que de npm.

```sh
npm ci
npm test
npm run build && npm pack
```

Le dépôt contient le client précompilé. Si vous modifiez le code source du client, recompilez-le et incluez les fichiers générés dans votre commit.

Les tests facultatifs utilisent des données isolées. Ils ne nécessitent aucun historique de conversation personnel.

```sh
# Exécuter les tests d’intégration supplémentaires avec la version correspondante du SDK de DSH
DSH_NOTE_MODULES="/path/to/dsh/node_modules/@deepseek-ai" npm test

# Exécuter les tests d’interaction avec Chrome installé sur cet ordinateur
CHROME_BIN="/path/to/chrome" npm run test:browser
```

Ces tests ne vérifient pas les réponses dans une session réelle. Après l’installation, envoyez une courte note et vérifiez que la réponse correspondante apparaît dans la boîte de réception. Pour les licences des dépendances tierces, consultez les [mentions relatives aux composants tiers](../NOTICE.md).

Le plugin suit la langue choisie dans DSH. Si cette langue n’est pas reconnue, il utilise l’anglais. Il ne traduit pas votre contenu.
