/**
 * Catalogue de l'atelier : toutes les complications du cahier des charges, avec leur fiche.
 * Les mécanismes animés (vague 5a) sont chargés à la demande (`mechanism: () => import(…)`).
 */
import type { ComplicationDef } from './types'

export const COMPLICATIONS: ComplicationDef[] = [
  // ------------------------------------------------------------------ temps
  {
    id: 'petite-seconde',
    name: 'Petite seconde',
    category: 'temps',
    short: 'La trotteuse dans un petit compteur, portée directement par la roue de secondes.',
    fiche: {
      principe:
        "La roue de secondes (quatrième roue) fait un tour par minute : il suffit de prolonger son pivot à travers la platine pour y chasser une aiguille. Placée hors du centre, souvent à 6 h ou à 9 h, elle n'a besoin d'aucun renvoi : c'est la disposition la plus simple et la plus ancienne.",
      pieces: [
        { nom: 'Roue de secondes', role: 'Un tour par minute, son pivot traverse la platine.' },
        { nom: 'Aiguille de petite seconde', role: 'Chassée sur ce pivot, dans un compteur gradué sur 60.' },
      ],
      histoire:
        "Disposition classique des montres de poche. La seconde au centre ne s'est généralisée qu'au XXe siècle, car elle demande de placer la roue de secondes au centre du mouvement ou d'ajouter un renvoi.",
      montres: ['Patek Philippe Calatrava 96 (1932)', 'A. Lange & Söhne Lange 1', 'Omega Speedmaster (petite seconde à 9 h)'],
      liaison: 'Aucune : c’est la roue de secondes du rouage elle-même.',
    },
    inVitrine: ['zenith-chronomaster', 'omega-speedmaster'],
  },
  {
    id: 'seconde-morte',
    name: 'Seconde morte',
    category: 'temps',
    short: 'La trotteuse avance par sauts d’une seconde entière, comme un quartz.',
    fiche: {
      principe:
        "Sur une montre mécanique, la trotteuse avance à chaque alternance : 6 à 10 petits pas par seconde. La seconde morte accumule ces petits pas dans un organe intermédiaire (un ressort ou une bascule armée en continu) et ne les libère qu'une fois par seconde : l'aiguille saute d'une seconde entière, puis s'immobilise.",
      pieces: [
        { nom: 'Étoile de seconde morte', role: "Étoile portée par l'axe de la trotteuse, retenue entre deux sauts." },
        { nom: 'Bascule (flirt)', role: 'Armée progressivement par le rouage, elle libère l’étoile une fois par seconde.' },
        { nom: 'Doigt de déclenchement', role: 'Porté par un mobile qui fait un tour par seconde.' },
      ],
      histoire:
        "L'horloger genevois Jean-Moïse Pouzait conçoit vers 1776 une seconde indépendante, destinée à la mesure précise (médecine, astronomie). La seconde morte a longtemps servi de gage de précision, avant que le quartz ne rende le saut de la trotteuse banal.",
      montres: ['Jaeger-LeCoultre Geophysic True Second', 'Grönefeld One Hertz'],
      liaison: 'Prise sur le rouage de finissage (un mobile qui fait un tour par seconde) ; la trotteuse n’est plus menée directement par la roue de secondes.',
    },
    mechanism: () => import('./mechanisms/deadbeat'),
  },
  {
    id: 'heure-sautante',
    name: 'Heure sautante',
    category: 'temps',
    short: 'Pas d’aiguille des heures : un chiffre saute dans un guichet à l’heure pile.',
    fiche: {
      principe:
        "Un disque des heures, maintenu par un sautoir, est avancé d'un cran à l'heure pile. Pendant l'heure, un limaçon arme un levier à ressort ; à la 60e minute, le levier tombe du limaçon et fait sauter le disque d'un coup.",
      pieces: [
        { nom: 'Disque des heures', role: 'Porte les 12 chiffres, maintenu par un sautoir.' },
        { nom: 'Limaçon et levier', role: 'Accumulent l’énergie pendant l’heure et la libèrent d’un coup.' },
      ],
      histoire:
        "Popularisée par les montres de poche à brevet Pallweber (fin du XIXe siècle), puis par les montres-bracelets de l'Art déco comme la Tank à Guichets de Cartier (1928).",
      montres: ['Cartier Tank à Guichets (1928)', 'A. Lange & Söhne Zeitwerk (heures et minutes sautantes)', 'IWC Pallweber'],
      liaison: 'Prise sur la minuterie (roue qui fait un tour par heure) ; l’énergie du saut est stockée dans un ressort armé pendant l’heure.',
    },
  },
  {
    id: 'retrograde',
    name: 'Affichage rétrograde',
    category: 'temps',
    short: 'L’aiguille parcourt un arc, puis revient instantanément à son point de départ.',
    fiche: {
      principe:
        "Au lieu de tourner, l'aiguille balaie un secteur gradué. Un limaçon lu par un râteau la fait avancer ; en fin de course, le palpeur tombe du limaçon et un ressort ramène l'aiguille à zéro en un éclair.",
      pieces: [
        { nom: 'Limaçon', role: 'Came en spirale qui fait un tour par cycle (jour, semaine, minute…).' },
        { nom: 'Râteau et ressort de rappel', role: 'Transforment la rotation en balayage, puis ramènent l’aiguille.' },
      ],
      histoire: 'Apprécié sur les montres de poche et régulateurs du XIXe siècle, il revient en force sur les montres-bracelets à partir des années 1990.',
      montres: ['Vacheron Constantin Patrimony jour-date rétrograde', 'Chanel Monsieur (minutes rétrogrades)'],
      liaison: 'Un limaçon entraîné par la minuterie ou par le mécanisme de calendrier.',
    },
  },
  {
    id: 'regulateur',
    name: 'Affichage régulateur',
    category: 'temps',
    short: 'Heures, minutes et secondes sur trois axes séparés, comme les horloges d’observatoire.',
    fiche: {
      principe:
        "Les minutes, au centre, ont la plus grande aiguille ; les heures et les secondes ont chacune leur compteur. On lit les minutes sans jamais les confondre avec les heures : c'était l'affichage des horloges de précision (régulateurs) qui servaient à régler les autres.",
      pieces: [
        { nom: 'Renvoi des heures', role: 'Déporte la roue des heures hors du centre.' },
        { nom: 'Trois aiguilles indépendantes', role: 'Chacune sur son axe.' },
      ],
      histoire: 'Hérité des régulateurs d’atelier et d’observatoire des XVIIIe et XIXe siècles.',
      montres: ['Chronoswiss Régulateur (1987)', 'Montblanc Star Legacy Régulateur'],
      liaison: 'Simple réorganisation de la minuterie : la roue des heures est déplacée par un renvoi.',
    },
  },
  {
    id: 'gmt',
    name: 'GMT / deuxième fuseau',
    category: 'temps',
    short: 'Une aiguille 24 h indique l’heure d’un deuxième fuseau horaire.',
    fiche: {
      principe:
        "Une roue 24 h, entraînée par la roue des heures dans le rapport 1:2, fait un tour par jour et porte une aiguille lue sur une échelle de 24 heures. Sur les « vrais » GMT, on fait sauter l'aiguille des heures locales d'une heure à la fois par la couronne, sans arrêter la montre : l'aiguille 24 h garde l'heure de référence.",
      pieces: [
        { nom: 'Roue 24 h', role: 'Un tour par jour, porte l’aiguille GMT.' },
        { nom: 'Roue des heures sautante', role: 'Sur un GMT « voyageur », elle peut sauter d’une heure par un sautoir.' },
        { nom: 'Lunette ou échelle 24 h', role: 'Permet de lire un troisième fuseau en la tournant.' },
      ],
      histoire: 'Rolex crée la GMT-Master en 1954 avec Pan Am, pour ses pilotes de ligne qui traversent les fuseaux horaires.',
      montres: ['Rolex GMT-Master II', 'Grand Seiko Spring Drive GMT'],
      liaison: 'Prise sur la roue des heures (minuterie), par une roue 24 h de rapport 1:2.',
    },
    mechanism: () => import('./mechanisms/gmt'),
  },
  {
    id: 'heure-universelle',
    name: 'Heure universelle',
    category: 'temps',
    short: 'Un disque 24 h tourne face à un anneau des villes : l’heure du monde entier.',
    fiche: {
      principe:
        "Un disque des 24 heures tourne en un jour, face à un anneau portant 24 villes (une par fuseau). On règle sa ville à 12 h : chaque ville lit alors son heure en face d'elle.",
      pieces: [
        { nom: 'Disque 24 h', role: 'Jour et nuit, un tour par jour.' },
        { nom: 'Anneau des villes', role: 'Les 24 fuseaux, parfois réglable par un poussoir.' },
      ],
      histoire: "L'horloger genevois Louis Cottier met au point ce système en 1931 ; Patek Philippe l'adopte à la fin des années 1930.",
      montres: ['Patek Philippe 5230 World Time', 'Vacheron Constantin Overseas World Time'],
      liaison: 'Roue 24 h entraînée par la minuterie.',
    },
  },
  {
    id: 'heure-siderale',
    name: 'Heure sidérale',
    category: 'temps',
    short: 'L’heure des étoiles : un jour sidéral dure 23 h 56 min 4 s.',
    fiche: {
      principe:
        "La Terre fait un tour par rapport aux étoiles en 23 h 56 min 4 s, un peu moins qu'un jour solaire. Un rouage aux rapports calculés (souvent à plusieurs étages pour approcher ce rapport irrationnel) fait tourner une aiguille à ce rythme : c'est l'heure des astronomes.",
      pieces: [{ nom: 'Rouage sidéral', role: 'Rapport de 365,2422 / 366,2422 approché par des engrenages.' }],
      histoire: 'Pièces d’observatoire et montres de poche astronomiques, puis grandes complications modernes.',
      montres: ['Patek Philippe Sky Moon Tourbillon', 'Vacheron Constantin 57260'],
      liaison: 'Rouage additionnel pris sur la minuterie.',
    },
  },
  {
    id: 'equation-du-temps',
    name: 'Équation du temps',
    category: 'temps',
    short: 'L’écart entre l’heure du cadran solaire et l’heure moyenne, au fil de l’année.',
    fiche: {
      principe:
        "Le Soleil ne passe pas au méridien tous les jours à midi pile : l'orbite elliptique de la Terre et l'inclinaison de son axe créent un écart qui varie de −14 à +16 minutes au fil de l'année. Une came en forme de haricot, qui fait un tour par an, est lue par un palpeur : l'aiguille indique cet écart.",
      pieces: [
        { nom: 'Came de l’équation', role: 'Profil calculé, un tour par an.' },
        { nom: 'Palpeur et râteau', role: 'Traduisent le rayon de la came en position d’aiguille.' },
      ],
      histoire: 'Pendules à équation du XVIIIe siècle, puis montres de poche de Breguet ; rares sur montre-bracelet.',
      montres: ['Audemars Piguet Jules Audemars Équation du temps', 'Breguet Marine Équation marchante'],
      liaison: 'Prise sur le calendrier (roue annuelle), lui-même entraîné une fois par jour.',
    },
  },
  // ------------------------------------------------------------------ calendriers
  {
    id: 'date',
    name: 'Date (quantième)',
    category: 'calendriers',
    short: 'Un anneau de 31 jours avancé d’un cran chaque nuit, vers minuit.',
    fiche: {
      principe:
        "Une roue 24 h, entraînée par la roue des heures, porte un doigt. Chaque nuit, ce doigt accroche une dent de l'anneau des quantièmes (31 dents) et le fait avancer d'un cran ; un sautoir à ressort tient l'anneau en place. Selon la construction, la date change lentement (« traînante »), en fin de course d'un coup de sautoir (« semi-instantanée ») ou en une fraction de seconde grâce à un ressort armé pendant la soirée (« instantanée »). Le mécanisme compte toujours 31 jours : il faut corriger après un mois de 30 jours et après février.",
      pieces: [
        { nom: 'Roue 24 h (d’entraînement)', role: 'Un tour par jour, porte le doigt de quantième.' },
        { nom: 'Anneau des quantièmes', role: '31 dents intérieures, chiffres 1 à 31 imprimés.' },
        { nom: 'Sautoir', role: 'Levier à ressort qui cale l’anneau entre deux dents.' },
        { nom: 'Correcteur', role: 'Couronne en position intermédiaire : avance rapide de la date.' },
      ],
      histoire:
        "La date apparaît sur les montres-bracelets dans les années 1930. En 1945, la Rolex Datejust est la première montre-bracelet automatique chronomètre à afficher la date dans un guichet ; la loupe Cyclope arrive en 1953.",
      montres: ['Rolex Datejust (1945)', 'Rolex Submariner Date'],
      liaison: 'Prise sur la roue des heures de la minuterie, qui entraîne la roue 24 h (rapport 1:2).',
    },
    mechanism: () => import('./mechanisms/date'),
    inVitrine: ['rolex-submariner-date', 'grand-seiko-spring-drive', 'zenith-chronomaster'],
  },
  {
    id: 'jour-date',
    name: 'Jour-date',
    category: 'calendriers',
    short: 'La date et le jour de la semaine, avancés la même nuit.',
    fiche: {
      principe:
        "Au quantième s'ajoute une étoile des jours à 7 branches (ou 14 pour un disque bilingue), portant le disque des jours. Un second doigt de la roue 24 h l'avance d'un cran chaque nuit ; son propre sautoir la maintient.",
      pieces: [
        { nom: 'Étoile des jours', role: '7 branches, porte le disque des jours.' },
        { nom: 'Sautoir des jours', role: 'Cale l’étoile entre deux sauts.' },
        { nom: 'Doigt des jours', role: 'Second doigt de la roue 24 h.' },
      ],
      histoire: 'La Rolex Day-Date (1956) est la première montre-bracelet à afficher le jour de la semaine écrit en toutes lettres.',
      montres: ['Rolex Day-Date (1956)', 'Seiko 5'],
      liaison: 'La même roue 24 h que la date, entraînée par la roue des heures.',
    },
    mechanism: () => import('./mechanisms/date').then((m) => ({ default: m.dateFactory({ day: true }) })),
  },
  {
    id: 'grande-date',
    name: 'Grande date',
    category: 'calendriers',
    short: 'Deux disques côte à côte (unités et dizaines) pour une date très lisible.',
    fiche: {
      principe:
        "Un disque des unités (0 à 9) et une croix des dizaines (0 à 3) affichent la date dans deux guichets voisins. Le disque des unités avance chaque jour ; la croix des dizaines avance quand les unités passent de 9 à 0, et un programme gère le passage de 31 à 01.",
      pieces: [
        { nom: 'Disque des unités', role: 'Chiffres 0 à 9, avance chaque jour.' },
        { nom: 'Croix des dizaines', role: 'Chiffres 0 à 3, avance tous les dix jours.' },
      ],
      histoire: "A. Lange & Söhne la lance en 1994 sur la Lange 1, inspirée de l'horloge à cinq minutes du Semperoper de Dresde.",
      montres: ['A. Lange & Söhne Lange 1', 'Glashütte Original Panorama Date'],
      liaison: 'Roue 24 h entraînée par la minuterie, souvent avec un saut instantané.',
    },
  },
  {
    id: 'calendrier-annuel',
    name: 'Calendrier annuel',
    category: 'calendriers',
    short: 'Distingue les mois de 30 et 31 jours : une seule correction par an, le 1er mars.',
    fiche: {
      principe:
        "Date, jour et mois. Une roue des mois (12 positions) porte un programme : à la fin d'un mois de 30 jours, il fait avancer la date de deux crans d'un coup (du 30 au 1er). Seul février n'est pas programmé : il faut corriger une fois par an, le 1er mars.",
      pieces: [
        { nom: 'Roue des mois', role: '12 positions, programme des mois courts.' },
        { nom: 'Doigt et pignons de mois', role: 'Font sauter le 31 quand le programme le demande.' },
        { nom: 'Anneau ou étoile des quantièmes', role: '31 positions.' },
      ],
      histoire: 'Patek Philippe brevète le calendrier annuel en 1996 (réf. 5035) : une complication utile entre la date simple et le quantième perpétuel.',
      montres: ['Patek Philippe 5035 (1996)', 'Patek Philippe 5396'],
      liaison: 'Même entraînement nocturne que la date (roue 24 h), plus un rouage des mois.',
    },
    mechanism: () => import('./mechanisms/calendar').then((m) => ({ default: m.calendarFactory('annuel') })),
  },
  {
    id: 'calendrier-perpetuel',
    name: 'Calendrier perpétuel',
    category: 'calendriers',
    short: 'Sait combien de jours compte chaque mois, années bissextiles comprises.',
    fiche: {
      principe:
        "Une came des 48 mois (quatre ans, une fois par mois un cran) porte des encoches de profondeurs différentes : 28, 29, 30 ou 31 jours. En fin de mois, le grand levier vient palper l'encoche du mois en cours et fait avancer la date d'autant de crans qu'il faut pour revenir au 1er. Aucune correction jusqu'au 1er mars 2100 (année séculaire non bissextile).",
      pieces: [
        { nom: 'Came des 48 mois', role: 'Programme de quatre ans : longueur de chaque mois.' },
        { nom: 'Grand levier', role: 'Palpe la came et règle le nombre de crans du saut de fin de mois.' },
        { nom: 'Étoile des quantièmes', role: '31 dents, porte l’aiguille de date.' },
        { nom: 'Indicateur des années bissextiles', role: 'Un tour en quatre ans.' },
      ],
      histoire:
        "L'Anglais Thomas Mudge réalise vers 1762 une montre de poche à quantième perpétuel. En 1925, Patek Philippe livre la première montre-bracelet à quantième perpétuel (n° 97 975).",
      montres: ['Patek Philippe 5270 (chronographe quantième perpétuel)', 'IWC Da Vinci (1985)', 'Audemars Piguet Royal Oak Quantième Perpétuel'],
      liaison: 'Entraîné une fois par jour par la roue 24 h ; tout le programme en découle.',
    },
    mechanism: () => import('./mechanisms/calendar'),
  },
  {
    id: 'calendrier-seculaire',
    name: 'Calendrier séculaire',
    category: 'calendriers',
    short: 'Le perpétuel qui connaît aussi les années séculaires : 1900 et 2100 non bissextiles.',
    fiche: {
      principe:
        "Au programme de quatre ans s'ajoute celui des siècles : les années divisibles par 100 ne sont pas bissextiles, sauf si elles sont divisibles par 400 (2000 l'était, 2100 ne le sera pas). Il faut une roue qui fait un tour en 400 ans.",
      pieces: [{ nom: 'Programme de 400 ans', role: 'Supprime le 29 février des années séculaires.' }],
      histoire: 'Réalisé par quelques maîtres horlogers indépendants et manufactures à la fin du XXe siècle.',
      montres: ['Svend Andersen Perpetual Secular Calendar (1996)', 'Franck Muller Aeternitas Mega 4'],
      liaison: 'Comme le quantième perpétuel.',
    },
  },
  {
    id: 'phase-de-lune',
    name: 'Phase de lune',
    category: 'calendriers',
    short: 'Deux lunes peintes sur un disque qui avance d’un cran par jour.',
    fiche: {
      principe:
        "Standard : un disque de 59 dents porte deux lunes ; avancé d'une dent par jour, il fait un demi-tour en 29,5 jours (la lunaison vraie dure 29,53 jours) : l'écart atteint un jour en un peu plus de deux ans et demi. Astronomique : un disque de 135 dents mené par un rouage de réduction approche la lunaison à quelques secondes près : un jour d'écart en plus d'un siècle.",
      pieces: [
        { nom: 'Disque de lune', role: '59 dents (standard) ou 135 dents (astronomique), deux lunes peintes.' },
        { nom: 'Doigt de lune', role: 'Porté par la roue 24 h, avance le disque chaque nuit.' },
        { nom: 'Guichet à « bosses »', role: 'Deux arrondis qui cachent la lune pour dessiner croissants et quartiers.' },
      ],
      histoire: 'Présente sur les horloges astronomiques depuis le Moyen Âge, puis sur les montres de poche ; elle devient la complication poétique par excellence.',
      montres: ['A. Lange & Söhne Grand Lange 1 Phases de Lune', 'Jaeger-LeCoultre Master Ultra Thin Moon', 'Patek Philippe 5396'],
      liaison: 'Un doigt sur la roue 24 h (comme la date) ; l’astronomique ajoute un rouage de réduction.',
    },
    mechanism: () => import('./mechanisms/moon'),
  },
  {
    id: 'calendriers-alternatifs',
    name: 'Calendriers alternatifs',
    category: 'calendriers',
    short: 'Calendriers chinois, hébraïque ou islamique : lunaires ou luni-solaires.',
    fiche: {
      principe:
        "Le calendrier islamique est purement lunaire (12 mois, 354 ou 355 jours) ; les calendriers chinois et hébraïque sont luni-solaires : ils ajoutent un 13e mois certaines années pour rester calés sur les saisons (cycle de 19 ans pour le calendrier hébraïque). Ces programmes irréguliers demandent des cames et des rouages très particuliers.",
      pieces: [{ nom: 'Programmes à cames', role: 'Mois embolismiques, années de longueur variable.' }],
      histoire: 'Longtemps réservés aux pièces uniques, ils apparaissent dans quelques grandes complications modernes.',
      montres: ['Blancpain Villeret Calendrier Chinois Traditionnel (2012)', 'Vacheron Constantin 57260 (calendrier hébraïque perpétuel)'],
      liaison: 'Entraînés une fois par jour, comme les autres calendriers.',
    },
  },
  // ------------------------------------------------------------------ chronographes
  {
    id: 'chrono-roue-a-colonnes',
    name: 'Chronographe à roue à colonnes',
    category: 'chronographes',
    short: 'Une roue crénelée, tournée d’un cran à chaque pression, commande tous les leviers.',
    fiche: {
      principe:
        "La roue à colonnes est le « cerveau » du chronographe. Chaque pression sur le poussoir la fait tourner d'un cran : les becs des leviers (embrayage, frein, marteaux) tombent entre deux colonnes ou montent sur l'une d'elles. Départ : l'embrayage relie le rouage au mobile de chronographe et le frein se lève. Arrêt : l'embrayage se retire et le frein pince la roue. Remise à zéro : les marteaux frappent les cœurs, qui ramènent les aiguilles à zéro par le plus court chemin.",
      pieces: [
        { nom: 'Roue à colonnes', role: 'Commande tous les leviers, un cran par pression.' },
        { nom: 'Embrayage horizontal', role: 'Une bascule approche la roue d’embrayage de la roue de chronographe.' },
        { nom: 'Frein', role: 'Pince la roue de chronographe à l’arrêt.' },
        { nom: 'Marteaux et cœurs', role: 'Remise à zéro : le cœur tourne jusqu’à présenter son creux au marteau.' },
        { nom: 'Compteur de minutes', role: 'Avancé d’un cran par minute par un doigt du mobile de chronographe.' },
      ],
      histoire:
        "Louis Moinet construit en 1816 un « compteur de tierces » ; Adolphe Nicole brevète en 1844 la remise à zéro par cœur. La roue à colonnes devient la référence des chronographes haut de gamme.",
      montres: ['Zenith El Primero (1969)', 'Rolex Daytona (cal. 4130)', 'A. Lange & Söhne Datograph', 'Omega Speedmaster (cal. 321)'],
      liaison: 'Prise en permanence sur la roue de secondes du rouage ; l’embrayage la relie ou non au mobile de chronographe.',
    },
    mechanism: () => import('./mechanisms/chrono'),
    inVitrine: ['zenith-chronomaster'],
  },
  {
    id: 'chrono-came',
    name: 'Chronographe à came',
    category: 'chronographes',
    short: 'Une came plate découpée remplace la roue à colonnes : plus simple à produire.',
    fiche: {
      principe:
        "Une came plate, découpée dans une tôle d'acier, remplace la roue à colonnes taillée dans la masse : chaque pression la fait avancer d'une position (elle tourne d'un cran, ou bascule selon les calibres) et ses bosses et ses creux commandent les mêmes leviers qu'une roue à colonnes : embrayer, freiner, remettre à zéro. Moins coûteuse à fabriquer, la came donne une sensation de poussoir plus ferme. L'embrayage peut être horizontal (roue d'embrayage sur bascule), à pignon oscillant, ou vertical (disques à friction sur l'axe du chronographe, démarrage sans à-coup).",
      pieces: [
        { nom: 'Came de commande', role: 'Avance d’une position à chaque pression et commande les leviers.' },
        { nom: 'Leviers de commande et ressorts', role: 'Transmettent les positions de la came.' },
        { nom: 'Embrayage', role: 'Horizontal, à pignon oscillant ou vertical selon le calibre.' },
      ],
      histoire: 'Généralisée dans les années 1970 par les calibres industriels, dont le Valjoux 7750 (1974).',
      montres: ['Valjoux 7750', 'Omega Speedmaster (cal. 1861 et 3861)', 'Lemania 5100'],
      liaison: 'Comme la roue à colonnes : prise sur la roue de secondes, reliée ou non par l’embrayage.',
    },
    mechanism: () => import('./mechanisms/chrono').then((m) => ({ default: m.chronoFactory({ kind: 'came' }) })),
    inVitrine: ['omega-speedmaster'],
  },
  {
    id: 'flyback',
    name: 'Flyback (retour en vol)',
    category: 'chronographes',
    short: 'Remise à zéro et redémarrage d’une seule pression, sans arrêter le chronographe.',
    fiche: {
      principe:
        "Sur un chronographe classique, il faut arrêter, remettre à zéro, puis relancer : trois pressions. Le flyback autorise la remise à zéro en marche : la pression débraye et freine le temps que les marteaux frappent les cœurs, puis au relâchement tout se réembraye et les aiguilles repartent de zéro.",
      pieces: [{ nom: 'Leviers de flyback', role: 'Débrayent le temps de la remise à zéro, puis rendent la main.' }],
      histoire: "Longines présente en 1936 le calibre 13ZN, premier chronographe flyback ; la fonction devient celle des chronographes d'aviateurs.",
      montres: ['Longines 13ZN (1936)', 'Breguet Type XX', 'A. Lange & Söhne Datograph'],
      liaison: 'Même liaison que le chronographe de base.',
    },
    mechanism: () => import('./mechanisms/chrono').then((m) => ({ default: m.chronoFactory({ kind: 'colonnes', flyback: true }) })),
  },
  {
    id: 'rattrapante',
    name: 'Rattrapante',
    category: 'chronographes',
    short: 'Deux aiguilles superposées pour mesurer des temps intermédiaires.',
    fiche: {
      principe:
        "Sous l'aiguille de chronographe, une seconde aiguille (la rattrapante) tourne avec elle. Une pression sur le poussoir de rattrapante referme une pince qui l'immobilise : on lit un temps intermédiaire pendant que l'autre continue. Une nouvelle pression ouvre la pince : son propre cœur et son levier la ramènent instantanément sur l'aiguille principale, qu'elle « rattrape ».",
      pieces: [
        { nom: 'Roue de rattrapante', role: 'Coaxiale à la roue de chronographe.' },
        { nom: 'Pince (frein)', role: 'Immobilise la roue de rattrapante.' },
        { nom: 'Cœur et levier de rattrapante', role: 'Ramènent l’aiguille sur l’aiguille principale.' },
      ],
      histoire: "Joseph Thaddäus Winnerl invente la rattrapante en 1831. C'est l'une des complications de chronographe les plus délicates à régler.",
      montres: ['Patek Philippe 5370', 'A. Lange & Söhne Double Split'],
      liaison: 'Montée sur le mobile de chronographe, elle-même embrayé sur le rouage.',
    },
    mechanism: () => import('./mechanisms/chrono').then((m) => ({ default: m.chronoFactory({ kind: 'colonnes', split: true }) })),
  },
  {
    id: 'foudroyante',
    name: 'Seconde foudroyante',
    category: 'chronographes',
    short: 'Une aiguille qui fait un tour par seconde, en quelques sauts, pour les fractions.',
    fiche: {
      principe: "Une aiguille, liée à l'échappement, fait un tour complet par seconde en 4, 6 ou 8 sauts : elle affiche les fractions de seconde.",
      pieces: [{ nom: 'Étoile foudroyante', role: 'Libérée à chaque alternance ou groupe d’alternances.' }],
      histoire: 'Utilisée au XIXe siècle pour les mesures de précision.',
      montres: ['Jaeger-LeCoultre Duomètre à Quantième Lunaire'],
      liaison: 'Prise très près de l’échappement.',
    },
  },
  {
    id: 'compteurs',
    name: 'Compteurs de minutes et d’heures',
    category: 'chronographes',
    short: 'Totalisent les minutes et les heures chronométrées.',
    fiche: {
      principe:
        "Le compteur de minutes est avancé d'un cran par minute par un doigt du mobile de chronographe (saut instantané ou semi-instantané). Le compteur d'heures est entraîné par le compteur de minutes, ou directement par un barillet. Chacun a son cœur pour la remise à zéro.",
      pieces: [
        { nom: 'Doigt d’entraînement', role: 'Un par tour du mobile de chronographe.' },
        { nom: 'Roue de compteur et sautoir', role: '30 minutes ou 12 heures.' },
      ],
      histoire: 'Complètent le chronographe dès le XIXe siècle.',
      montres: ['Zenith El Primero', 'Rolex Daytona'],
      liaison: 'Menés par le mobile de chronographe.',
    },
  },
  // ------------------------------------------------------------------ sonneries
  {
    id: 'repetition-minutes',
    name: 'Répétition minutes',
    category: 'sonneries',
    short: 'Sonne l’heure à la demande : heures, quarts et minutes sur deux gongs.',
    fiche: {
      principe:
        "En tirant le verrou, on arme un ressort de sonnerie. Trois râteaux palpent trois limaçons : celui des heures (12 marches), celui des quarts et celui des minutes. Puis le mécanisme se détend, freiné par un régulateur : le marteau grave frappe les heures, les deux marteaux sonnent les quarts (grave-aigu), le marteau aigu frappe les minutes. Une pièce « tout-ou-rien » interdit la sonnerie si le verrou n'a pas été tiré à fond.",
      pieces: [
        { nom: 'Verrou et ressort de sonnerie', role: 'Armés par le porteur.' },
        { nom: 'Limaçons (heures, quarts, minutes)', role: 'Portent l’heure à sonner.' },
        { nom: 'Râteaux', role: 'Palpent les limaçons, puis libèrent les coups un à un.' },
        { nom: 'Marteaux et gongs', role: 'Deux timbres : grave et aigu.' },
        { nom: 'Régulateur', role: 'Freine la détente pour espacer les coups régulièrement.' },
        { nom: 'Tout-ou-rien', role: 'Pas de sonnerie fausse si l’armement est incomplet.' },
      ],
      histoire:
        "Avant l'éclairage électrique, on lisait l'heure à l'oreille dans l'obscurité. Vers 1687, les Anglais Daniel Quare et Edward Barlow se disputent le brevet de la montre à répétition ; la répétition minutes devient ensuite le sommet de l'horlogerie.",
      montres: ['Patek Philippe Grandmaster Chime', 'Vacheron Constantin 57260', 'A. Lange & Söhne Zeitwerk Minute Repeater'],
      liaison: 'Énergie propre (ressort armé par le verrou) ; lit l’heure sur les limaçons portés par la minuterie.',
    },
  },
  {
    id: 'repetition-quarts',
    name: 'Répétition quarts / cinq minutes',
    category: 'sonneries',
    short: 'Sonne les heures puis les quarts, ou les tranches de cinq minutes.',
    fiche: {
      principe: "Même principe que la répétition minutes, avec un limaçon de moins : on entend les heures puis les quarts (ou le nombre de tranches de cinq minutes).",
      pieces: [{ nom: 'Limaçons et râteaux', role: 'Heures et quarts (ou cinq minutes).' }],
      histoire: 'Fréquente sur les montres de poche des XVIIIe et XIXe siècles.',
      montres: ['Montres de poche à répétition des XVIIIe et XIXe siècles'],
      liaison: 'Ressort de sonnerie armé par un verrou ou un poussoir.',
    },
  },
  {
    id: 'grande-sonnerie',
    name: 'Grande et petite sonnerie',
    category: 'sonneries',
    short: 'La montre sonne d’elle-même au passage des heures et des quarts.',
    fiche: {
      principe:
        "Comme une horloge de clocher : en grande sonnerie, la montre sonne à chaque quart l'heure puis les quarts ; en petite sonnerie, l'heure seulement à l'heure pile. Un barillet de sonnerie séparé, remonté avec celui du mouvement, fournit l'énergie ; un sélecteur choisit le mode ou le silence.",
      pieces: [
        { nom: 'Barillet de sonnerie', role: 'Énergie des coups, séparée de celle du mouvement.' },
        { nom: 'Déclenchement au passage', role: 'Libère la sonnerie à chaque quart.' },
      ],
      histoire: "Philippe Dufour présente en 1992 la première montre-bracelet à grande sonnerie.",
      montres: ['Philippe Dufour Grande Sonnerie (1992)', 'Patek Philippe Grandmaster Chime'],
      liaison: 'Déclenchée par la minuterie, énergie d’un barillet dédié.',
    },
  },
  {
    id: 'reveil',
    name: 'Réveil',
    category: 'sonneries',
    short: 'Un marteau vibre contre la boîte à l’heure choisie.',
    fiche: {
      principe: "Un barillet dédié, remonté par une seconde couronne, entraîne un marteau qui frappe très vite un timbre ou un plot de la boîte. Une roue de réveil, réglée sur l'heure voulue, présente une encoche qui libère la sonnerie.",
      pieces: [
        { nom: 'Barillet de réveil', role: 'Énergie de la sonnerie.' },
        { nom: 'Roue de réveil', role: 'Réglée sur l’heure du réveil, libère le marteau.' },
      ],
      histoire: 'Vulcain lance la Cricket en 1947, Jaeger-LeCoultre la Memovox en 1950.',
      montres: ['Vulcain Cricket (1947)', 'Jaeger-LeCoultre Memovox (1950)'],
      liaison: 'Déclenché par la roue des heures, énergie d’un barillet dédié.',
    },
  },
  // ------------------------------------------------------------------ régulation
  {
    id: 'tourbillon',
    name: 'Tourbillon',
    category: 'regulation',
    short: 'L’échappement et le balancier tournent dans une cage, un tour par minute.',
    fiche: {
      principe:
        "Dans une montre de poche portée verticalement, la gravité fait avancer ou retarder le balancier selon sa position. Breguet place tout l'organe réglant (balancier, spiral, ancre, roue d'échappement) dans une cage qui tourne sur elle-même : les erreurs se compensent sur un tour. Le pignon d'échappement roule autour d'une roue de secondes fixe ; la cage, menée par la quatrième roue, avance à chaque battement.",
      pieces: [
        { nom: 'Cage', role: 'Porte l’organe réglant, un tour par minute.' },
        { nom: 'Roue de secondes fixe', role: 'Le pignon d’échappement roule sur elle.' },
        { nom: 'Balancier, ancre, roue d’échappement', role: 'L’échappement habituel, dans la cage.' },
      ],
      histoire: 'Abraham-Louis Breguet dépose le brevet du tourbillon en 1801.',
      montres: ['Breguet Classique Tourbillon', 'A. Lange & Söhne Tourbograph'],
      liaison: 'La cage remplace la roue de secondes : elle reçoit l’énergie de la roue moyenne.',
    },
  },
  {
    id: 'tourbillon-multi-axes',
    name: 'Tourbillon multi-axes',
    category: 'regulation',
    short: 'La cage tourne sur deux ou trois axes à la fois.',
    fiche: {
      principe: "Une cage dans une cage : en tournant sur plusieurs axes, l'organe réglant parcourt toutes les positions, y compris celles d'une montre-bracelet posée à plat.",
      pieces: [{ nom: 'Cages imbriquées', role: 'Chacune sur son axe et à sa vitesse.' }],
      histoire: 'Né au début des années 2000 avec les grandes manufactures et les indépendants.',
      montres: ['Jaeger-LeCoultre Gyrotourbillon 1 (2004)', 'Greubel Forsey Double Tourbillon 30°'],
      liaison: 'Comme le tourbillon : la cage extérieure reçoit l’énergie du rouage.',
    },
  },
  {
    id: 'carrousel',
    name: 'Carrousel',
    category: 'regulation',
    short: 'Une cage tournante entraînée différemment du tourbillon.',
    fiche: {
      principe:
        "Comme le tourbillon, l'organe réglant tourne dans une cage ; mais la cage et l'échappement sont menés par deux chemins séparés du rouage : si la cage s'arrête, la montre continue de battre.",
      pieces: [{ nom: 'Double train', role: 'L’un pour la cage, l’autre pour l’échappement.' }],
      histoire: 'Inventé par Bahne Bonniksen à Coventry en 1892.',
      montres: ['Blancpain Carrousel'],
      liaison: 'Deux prises sur le rouage de finissage.',
    },
  },
  {
    id: 'fusee-chaine',
    name: 'Fusée-chaîne',
    category: 'regulation',
    short: 'Une chaîne s’enroule sur un cône : le couple du ressort devient constant.',
    fiche: {
      principe:
        "Un ressort bien armé pousse fort, un ressort presque détendu pousse faiblement : la marche varie. La fusée compense : la chaîne tire sur le petit rayon du cône quand le ressort est armé, sur le grand quand il est détendu. Le couple transmis au rouage reste presque constant.",
      pieces: [
        { nom: 'Barillet', role: 'Contient le ressort et reçoit la chaîne.' },
        { nom: 'Fusée', role: 'Cône à gorge hélicoïdale, porte la roue de fusée.' },
        { nom: 'Chaîne', role: 'Des centaines de maillons minuscules.' },
        { nom: 'Force de maintien', role: 'Garde la montre en marche pendant le remontage.' },
      ],
      histoire:
        "La fusée apparaît au XVe siècle (on la trouve dans les dessins de Léonard de Vinci) ; la chaîne remplace la corde à boyau vers 1664. A. Lange & Söhne la ramène en 1994 dans la Tourbillon Pour le Mérite.",
      montres: ['A. Lange & Söhne Tourbillon Pour le Mérite (1994)', 'Breguet Tradition Fusée Tourbillon'],
      liaison: 'Remplace l’entraînement direct barillet → rouage : la roue de fusée mène la roue de centre.',
    },
  },
  {
    id: 'force-constante',
    name: 'Force constante / remontoir d’égalité',
    category: 'regulation',
    short: 'Un petit ressort intermédiaire, réarmé à intervalles réguliers, alimente l’échappement.',
    fiche: {
      principe:
        "Entre le rouage et l'échappement, un petit ressort est réarmé toutes les quelques secondes par le rouage. L'échappement ne reçoit que la force de ce petit ressort, toujours la même : l'amplitude du balancier ne dépend plus de l'état du grand ressort.",
      pieces: [{ nom: 'Remontoir d’égalité', role: 'Ressort intermédiaire et son déclenchement.' }],
      histoire: 'Utilisé par les horlogers de précision depuis le XVIIIe siècle, il réapparaît dans des pièces modernes.',
      montres: ['F.P. Journe Tourbillon Souverain', 'A. Lange & Söhne Lange 31', 'Girard-Perregaux Constant Escapement'],
      liaison: 'Inséré entre la roue de secondes et l’échappement.',
    },
  },
  // ------------------------------------------------------------------ autres
  {
    id: 'reserve-de-marche',
    name: 'Réserve de marche',
    category: 'autres',
    short: 'Une aiguille indique l’énergie restant dans le ressort.',
    fiche: {
      principe:
        "La réserve, c'est la différence entre ce qu'on a remonté et ce que la montre a consommé. Un différentiel la calcule : l'une de ses entrées suit l'arbre de barillet (remontage), l'autre suit le tambour (marche) ; sa sortie, qui ne bouge que de la différence, porte l'aiguille.",
      pieces: [
        { nom: 'Différentiel', role: 'Soustrait la marche du remontage.' },
        { nom: 'Entrée remontage', role: 'Menée par l’arbre de barillet et le rochet.' },
        { nom: 'Entrée marche', role: 'Menée par le tambour de barillet.' },
        { nom: 'Aiguille de réserve', role: 'Sur un secteur gradué en heures.' },
      ],
      histoire: 'Les chronomètres de marine affichaient déjà un indicateur « haut – bas » de leur remontage.',
      montres: ['Grand Seiko Spring Drive (9R65)', 'A. Lange & Söhne Lange 1 (« Auf / Ab »)'],
      liaison: 'Deux prises sur le barillet : son arbre (remontage) et son tambour (marche).',
    },
    mechanism: () => import('./mechanisms/powerReserve'),
    inVitrine: ['grand-seiko-spring-drive'],
  },
  {
    id: 'remontage-automatique',
    name: 'Remontage automatique (rotor, micro-rotor)',
    category: 'autres',
    short: 'Une masse oscillante remonte le ressort au gré des gestes du poignet.',
    fiche: {
      principe:
        "Une masse excentrée pivote au moindre mouvement. Un inverseur redresse ses rotations dans les deux sens, un train de réduction démultiplie jusqu'au rochet, et une bride glissante protège le ressort une fois plein. Le micro-rotor, logé dans l'épaisseur du mouvement, permet des calibres extra-plats.",
      pieces: [
        { nom: 'Masse oscillante', role: 'Rotor plein ou micro-rotor décentré.' },
        { nom: 'Inverseur', role: 'Redresse les deux sens de rotation.' },
        { nom: 'Bride glissante', role: 'Évite de casser le ressort une fois remonté.' },
      ],
      histoire:
        "Abraham-Louis Perrelet construit vers 1770 une montre « perpétuelle » à masse oscillante. John Harwood brevète la première montre-bracelet automatique (1923) ; Rolex introduit le rotor à 360° en 1931 (Oyster Perpetual). Le micro-rotor apparaît au milieu des années 1950.",
      montres: ['Rolex Submariner (dans la vitrine)', 'Patek Philippe Calatrava, calibre 240 (dans la vitrine)', 'Universal Genève Polerouter (micro-rotor)'],
      liaison: 'Mène le rochet du barillet, en parallèle du remontage par la couronne.',
    },
    inVitrine: ['rolex-submariner-date', 'patek-calatrava', 'grand-seiko-spring-drive', 'cartier-santos', 'zenith-chronomaster'],
  },
  {
    id: 'carte-du-ciel',
    name: 'Carte du ciel',
    category: 'autres',
    short: 'Un disque étoilé montre le ciel nocturne au-dessus d’un lieu donné.',
    fiche: {
      principe: "Un disque imprimé des étoiles tourne en un jour sidéral ; une ellipse découpée dans le cadran délimite la partie du ciel visible à la latitude choisie.",
      pieces: [{ nom: 'Disque céleste', role: 'Un tour par jour sidéral.' }],
      histoire: 'Hérité des astrolabes et des horloges astronomiques.',
      montres: ['Patek Philippe Sky Moon Tourbillon', 'Vacheron Constantin 57260'],
      liaison: 'Rouage sidéral pris sur la minuterie.',
    },
  },
  {
    id: 'heure-des-marees',
    name: 'Heure des marées',
    category: 'autres',
    short: 'Le rythme des marées, réglé sur la Lune : 12 h 25 min entre deux pleines mers.',
    fiche: {
      principe: "Les marées suivent surtout la Lune : deux pleines mers par jour lunaire (24 h 50 min). Un rouage à ce rythme, combiné à la phase de lune, indique marée haute et coefficient.",
      pieces: [{ nom: 'Rouage lunaire', role: 'Un tour par jour lunaire.' }],
      histoire: 'Instruments de navigation, puis montres « marines ».',
      montres: ['Ulysse Nardin Moonstruck'],
      liaison: 'Pris sur la minuterie ou sur la phase de lune.',
    },
  },
  {
    id: 'lever-coucher-soleil',
    name: 'Lever et coucher du soleil',
    category: 'autres',
    short: 'Les heures du lever et du coucher du soleil pour une ville donnée.',
    fiche: {
      principe: "Deux cames annuelles, calculées pour la latitude d'une ville, sont lues par des palpeurs qui positionnent les aiguilles du lever et du coucher.",
      pieces: [{ nom: 'Cames annuelles', role: 'Profils calculés pour une latitude.' }],
      histoire: 'Grandes complications astronomiques.',
      montres: ['Vacheron Constantin 57260'],
      liaison: 'Prise sur le calendrier (roue annuelle).',
    },
  },
]

export const complicationById = (id: string) => COMPLICATIONS.find((c) => c.id === id)
