/**
 * Instructions d'exécution des exercices du catalogue, en français.
 * Chargé à la demande par js/data/exercise-instructions.js. Produit une fois
 * depuis le jeu de données (correspondances vérifiées à la main) ; une entrée
 * se corrige ou s'ajoute directement ici, en gardant le même id dans les deux
 * fichiers de langue.
 *
 * Une entrée par id du catalogue (js/data/exercises-seed.js) : les étapes, dans
 * l'ordre. Le commentaire au-dessus de chaque entrée en donne la source :
 *   « 0025 barbell bench press » : id et nom de l'exercice correspondant dans
 *     le jeu de données exercises-dataset (https://github.com/hasaneyldrm/exercises-dataset),
 *     Copyright (c) 2026 Hasan Emir Yıldırım, licence MIT : voir
 *     js/data/LICENCE-exercises-dataset.txt. Seuls ses textes sont repris ;
 *     ses images et animations (« © Gym visual ») ne le sont pas.
 *   « Gros Monsieur » : texte rédigé pour l'appli, faute d'équivalent sûr.
 */
export default {
  // 0043 barbell full squat
  ex_squat_barbell: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules, les orteils légèrement tournés vers l\'extérieur.',
    'Tiens la barre en travers du haut de ton dos, en la faisant reposer sur tes trapèzes ou tes deltoïdes postérieurs.',
    'Gaine ta sangle abdominale et garde ta poitrine relevée pendant que tu commences à abaisser ton corps.',
    'Fléchis les genoux et les hanches en poussant tes hanches vers l\'arrière et vers le bas comme si tu t\'asseyais sur une chaise.',
    'Descends jusqu\'à ce que tes cuisses soient parallèles au sol ou légèrement en dessous.',
    'Garde les genoux alignés avec les orteils et le poids dans les talons.',
    'Pousse sur tes talons pour te relever, en étendant tes hanches et tes genoux.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0042 barbell front squat
  ex_front_squat_barbell: [
    'Commence debout, les pieds écartés à la largeur des épaules, les orteils légèrement tournés vers l\'extérieur.',
    'Tiens la barre devant tes épaules, en la faisant reposer sur ta clavicule et tes épaules.',
    'Gaine ta sangle abdominale et garde ta poitrine relevée pendant que tu abaisses ton corps en position de squat, en poussant tes hanches vers l\'arrière et en pliant tes genoux.',
    'Descends jusqu\'à ce que tes cuisses soient parallèles au sol, ou aussi bas que tu peux confortablement aller.',
    'Marque une pause en bas, puis pousse sur tes talons pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0046 barbell hack squat
  ex_hack_squat_barbell: [
    'Commence debout, les pieds écartés à la largeur des épaules et les orteils légèrement tournés vers l\'extérieur.',
    'Tiens la barre derrière tes jambes, en la faisant reposer sur le haut de tes cuisses.',
    'Abaisse ton corps en fléchissant les genoux et les hanches, en gardant ton dos droit et ta poitrine relevée.',
    'Continue à descendre jusqu\'à ce que tes cuisses soient parallèles au sol, ou aussi bas que tu peux confortablement aller.',
    'Marque une pause, puis pousse sur tes talons pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0085 barbell romanian deadlift
  ex_romanian_deadlift_barbell: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules et les orteils pointés vers l\'avant.',
    'Tiens la barre en prise pronation, les mains un peu plus écartées que la largeur des épaules.',
    'Fléchis les hanches en gardant ton dos droit et tes genoux légèrement fléchis.',
    'Abaisse la barre vers le sol, en la gardant près de ton corps.',
    'Sens l\'étirement dans tes ischio-jambiers en abaissant la barre.',
    'Une fois que tu ressens un étirement dans tes ischio-jambiers, pousse tes hanches vers l\'avant et redresse-toi.',
    'Contracte tes fessiers en haut du mouvement.',
    'Abaisse la barre jusqu\'à la position de départ et répète pour le nombre de répétitions souhaité.',
  ],
  // 0032 barbell deadlift
  ex_deadlift_barbell: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules et la barre au sol devant toi.',
    'Fléchis les genoux et bascule au niveau des hanches pour abaisser ton torse et saisir la barre en prise pronation, les mains légèrement plus écartées que la largeur des épaules.',
    'Garde le dos droit et la poitrine relevée pendant que tu pousses sur tes talons pour soulever la barre du sol, en étendant tes hanches et tes genoux.',
    'En te redressant, contracte tes fessiers et garde ta sangle abdominale gainée.',
    'Abaisse la barre jusqu\'au sol en fléchissant les hanches et les genoux, en gardant ton dos droit.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0117 barbell sumo deadlift
  ex_sumo_deadlift_barbell: [
    'Tiens-toi debout, les pieds plus écartés que la largeur des épaules, les orteils tournés vers l\'extérieur.',
    'Place une barre au sol devant toi, centrée entre tes pieds.',
    'Fléchis les genoux et abaisse tes hanches, en gardant le dos droit et la poitrine relevée, pour saisir la barre en prise pronation.',
    'Gaine ta sangle abdominale et pousse sur tes talons pour soulever la barre du sol, en étendant tes hanches et tes genoux simultanément.',
    'En soulevant, garde ta poitrine ouverte et ton dos droit, et pousse tes hanches vers l\'avant pour bien engager tes fessiers.',
    'Marque une pause en haut, puis abaisse lentement la barre pour revenir à la position de départ, en gardant le contrôle tout au long du mouvement.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0025 barbell bench press
  ex_bench_press_barbell: [
    'Allonge-toi à plat sur un banc, les pieds à plat au sol et le dos plaqué contre le banc.',
    'Saisis la barre avec une prise en pronation un peu plus large que la largeur des épaules.',
    'Soulève la barre du rack et maintiens-la directement au-dessus de ta poitrine, les bras complètement tendus.',
    'Abaisse lentement la barre vers ta poitrine, en gardant tes coudes serrés.',
    'Marque une pause lorsque la barre touche ta poitrine.',
    'Repousse la barre vers le haut jusqu\'à la position de départ en étendant tes bras.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0047 barbell incline bench press
  ex_incline_bench_press_barbell: [
    'Installe un banc incliné à un angle de 45 degrés.',
    'Allonge-toi sur le banc, les pieds à plat au sol.',
    'Saisis la barre avec une prise en pronation, un peu plus large que la largeur des épaules.',
    'Sors la barre du support et abaisse-la lentement vers ta poitrine, en gardant les coudes à un angle de 45 degrés.',
    'Marque une pause en bas, puis pousse la barre vers le haut jusqu\'à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0033 barbell decline bench press
  ex_decline_bench_press_barbell: [
    'Allonge-toi sur un banc décliné, les pieds bloqués et la tête plus basse que les hanches.',
    'Saisis la barre avec une prise en pronation un peu plus large que la largeur des épaules.',
    'Sors la barre du support et abaisse-la lentement vers ta poitrine, en gardant les coudes rentrés.',
    'Marque une pause en bas, puis pousse la barre vers le haut jusqu\'à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 1457 barbell standing wide military press
  ex_military_press_barbell: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules et tiens la barre en prise pronation, légèrement plus large que la largeur des épaules.',
    'Soulève la barre à hauteur des épaules, en gardant tes coudes légèrement devant la barre.',
    'Développe la barre au-dessus de ta tête, en tendant complètement tes bras.',
    'Abaisse la barre à hauteur des épaules et répète pour le nombre de répétitions souhaité.',
  ],
  // Gros Monsieur
  ex_push_press_barbell: [
    'Barre sur le haut de la poitrine.',
    'Fléchissez légèrement les genoux puis tendez-les d\'un coup pour lancer la barre, et finissez le mouvement avec les bras.',
    'Redescendez la barre sur la poitrine en amortissant.',
  ],
  // 0027 barbell bent over row
  ex_bent_over_row_barbell: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules et les genoux légèrement fléchis.',
    'Penche-toi vers l\'avant au niveau des hanches en gardant ton dos droit et ta poitrine haute.',
    'Saisis la barre avec une prise en pronation, les mains un peu plus larges que la largeur des épaules.',
    'Tire la barre vers le bas de ta poitrine en rétractant tes omoplates et en contractant les muscles de ton dos.',
    'Marque une pause en haut, puis abaisse lentement la barre pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 3017 barbell pendlay row
  ex_pendlay_row_barbell: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules et les genoux légèrement fléchis.',
    'Penche-toi vers l\'avant au niveau des hanches en gardant ton dos droit et ta poitrine haute.',
    'Saisis la barre avec une prise en pronation, un peu plus large que la largeur des épaules.',
    'Tire la barre vers le haut de ton abdomen, en contractant tes omoplates.',
    'Abaisse la barre jusqu\'à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0120 barbell upright row
  ex_upright_row_barbell: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules et tiens une barre en prise pronation, les mains légèrement plus écartées que la largeur des épaules.',
    'Laisse la barre pendre devant tes cuisses, les bras entièrement tendus.',
    'En gardant le dos droit et la sangle abdominale gainée, expire et soulève la barre droit vers ton menton, en menant avec tes coudes.',
    'Marque une pause en haut, puis inspire et abaisse lentement la barre pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0031 barbell curl
  ex_bicep_curl_barbell: [
    'Tiens-toi bien droit, les pieds écartés à la largeur des épaules, et tiens une barre en prise supination, les paumes tournées vers l\'avant.',
    'Garde tes coudes près de ton torse et expire pendant que tu enroules les poids en contractant tes biceps.',
    'Continue à lever la barre jusqu\'à ce que tes biceps soient complètement contractés et que la barre soit à hauteur d\'épaule.',
    'Maintiens la position contractée pendant une brève pause en contractant tes biceps.',
    'Inspire pendant que tu commences lentement à abaisser la barre jusqu\'à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0447 ez barbell curl
  ex_ez_curl_barbell: [
    'Tiens-toi bien droit, les pieds écartés à la largeur des épaules, et tiens la barre EZ en prise supination, les paumes tournées vers le haut.',
    'Garde tes coudes près de ton torse et le haut de tes bras immobile tout au long du mouvement.',
    'Expire en remontant la barre vers tes épaules, en contractant tes biceps.',
    'Marque une pause en haut, puis inspire en abaissant lentement la barre pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0060 barbell lying triceps extension skull crusher
  ex_skullcrusher_barbell: [
    'Allonge-toi à plat sur un banc, les pieds à plat au sol et la tête au bout du banc.',
    'Tiens la barre en prise pronation, les mains écartées à la largeur des épaules, et étends tes bras droit au-dessus de ta poitrine.',
    'En gardant le haut des bras immobile, abaisse lentement la barre vers ton front en fléchissant tes coudes.',
    'Marque une pause lorsque la barre est juste au-dessus de ton front, puis étends tes bras pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0030 barbell close-grip bench press
  ex_close_grip_bench_press_barbell: [
    'Allonge-toi à plat sur un banc, les pieds à plat au sol et le dos plaqué contre le banc.',
    'Saisis la barre avec une prise serrée, un peu plus étroite que la largeur des épaules.',
    'Sors la barre du support et abaisse-la lentement vers ta poitrine, en gardant les coudes près du corps.',
    'Marque une pause lorsque la barre touche ta poitrine.',
    'Repousse la barre vers le haut jusqu\'à la position de départ en tendant complètement tes bras.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // Gros Monsieur
  ex_hip_thrust_barbell: [
    'Haut du dos calé contre un banc, barre sur le pli des hanches, pieds à plat.',
    'Montez le bassin jusqu\'à aligner épaules, hanches et genoux en serrant les fessiers.',
    'Redescendez sans poser les fesses au sol.',
  ],
  // 0044 barbell good morning
  ex_good_morning_barbell: [
    'Commence debout, les pieds écartés à la largeur des épaules et la barre posée sur le haut du dos.',
    'En gardant le dos droit et ta sangle abdominale gainée, bascule vers l\'avant au niveau des hanches, en poussant tes fessiers vers l\'arrière comme si tu essayais de toucher le mur derrière toi avec tes fessiers.',
    'Abaisse ton torse jusqu\'à ce qu\'il soit parallèle au sol, en ressentant un étirement dans tes ischio-jambiers.',
    'Marque une pause, puis reviens à la position de départ en contractant tes fessiers et en poussant tes hanches vers l\'avant.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 1760 dumbbell goblet squat
  ex_goblet_squat_dumbbell: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules, en tenant un haltère verticalement contre ta poitrine à deux mains.',
    'En gardant la poitrine relevée et la sangle abdominale gainée, abaisse ton corps en position de squat en poussant tes hanches vers l\'arrière et en fléchissant tes genoux.',
    'Continue à descendre jusqu\'à ce que tes cuisses soient parallèles au sol, ou aussi bas que tu peux confortablement aller.',
    'Marque une pause en bas, puis pousse sur tes talons pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 1459 dumbbell romanian deadlift
  ex_romanian_deadlift_dumbbell: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules, en tenant un haltère dans chaque main en prise pronation.',
    'En gardant le dos droit et ta sangle abdominale gainée, bascule au niveau des hanches et abaisse les haltères vers le sol, en laissant tes genoux se fléchir légèrement.',
    'Abaisse les haltères jusqu\'à ce que tu ressentes un étirement dans tes ischio-jambiers, puis pousse sur tes talons et gaine tes fessiers pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0289 dumbbell bench press
  ex_dumbbell_press: [
    'Allonge-toi à plat sur un banc, les pieds à plat au sol et le dos plaqué contre le banc.',
    'Tiens un haltère dans chaque main, les paumes tournées vers l\'avant et les bras étendus au-dessus de ta poitrine.',
    'Abaisse lentement les haltères sur les côtés de ta poitrine, en gardant tes coudes à un angle de 90 degrés.',
    'Marque une pause, puis repousse les haltères vers le haut jusqu\'à la position de départ, en tendant complètement tes bras.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0314 dumbbell incline bench press
  ex_incline_dumbbell_press: [
    'Installe un banc incliné à un angle de 45 degrés.',
    'Assieds-toi sur le banc, les pieds à plat sur le sol et le dos pressé fermement contre le banc.',
    'Tiens un haltère dans chaque main, les paumes tournées vers l\'avant, et lève-les à hauteur des épaules.',
    'Abaisse lentement les haltères vers les côtés de ta poitrine, en gardant tes coudes à un angle de 90 degrés.',
    'Repousse les haltères vers le haut jusqu\'à la position de départ en tendant complètement tes bras.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0308 dumbbell fly
  ex_dumbbell_fly: [
    'Allonge-toi à plat sur un banc avec un haltère dans chaque main, les paumes se faisant face.',
    'Étends les bras droit au-dessus de la poitrine, avec une légère flexion dans les coudes.',
    'En gardant une légère flexion des coudes, abaisse les bras sur les côtés en un large arc jusqu\'à ressentir un étirement dans la poitrine.',
    'Marque une pause, puis inverse le mouvement et ramène les haltères vers le haut jusqu\'à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0426 dumbbell standing overhead press
  ex_shoulder_press_dumbbell: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules, en tenant un haltère dans chaque main à hauteur d\'épaule, paumes tournées vers l\'avant.',
    'Pousse les haltères vers le haut jusqu\'à ce que tes bras soient complètement tendus au-dessus de ta tête.',
    'Marque une pause en haut, puis abaisse lentement les haltères à hauteur des épaules.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0334 dumbbell lateral raise
  ex_lateral_raise_dumbbell: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules et tiens un haltère dans chaque main, paumes tournées vers ton corps.',
    'Garde le dos droit et gaine ta sangle abdominale.',
    'Lève tes bras sur les côtés jusqu\'à ce qu\'ils soient parallèles au sol, en gardant une légère flexion dans tes coudes.',
    'Marque une pause en haut, puis abaisse lentement tes bras pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0310 dumbbell front raise
  ex_front_raise_dumbbell: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules, en tenant un haltère dans chaque main, paumes tournées vers tes cuisses.',
    'En gardant les bras tendus, expire et lève les haltères devant toi jusqu\'à ce qu\'ils soient à hauteur d\'épaule.',
    'Marque une pause en haut, puis inspire et abaisse lentement les haltères pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0293 dumbbell bent over row
  ex_bent_over_row_dumbbell: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules, les genoux légèrement fléchis, et tiens un haltère dans chaque main, paumes tournées vers ton corps.',
    'Penche-toi vers l\'avant au niveau des hanches en gardant ton dos droit et ta sangle abdominale gainée.',
    'Laisse tes bras pendre droit vers le bas en direction du sol, les coudes légèrement fléchis.',
    'Tire les haltères vers ta poitrine en contractant tes omoplates l\'une vers l\'autre.',
    'Marque une pause en haut, puis abaisse lentement les haltères pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0292 dumbbell one arm bent-over row
  ex_dumbbell_row: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules, en tenant un haltère d\'une main, paume tournée vers ton corps.',
    'Fléchis légèrement les genoux et bascule vers l\'avant au niveau des hanches en gardant le dos droit et ta sangle abdominale gainée.',
    'Laisse l\'haltère pendre droit vers le bas en direction du sol, le bras entièrement tendu.',
    'Tire l\'haltère vers le haut en direction de ta poitrine, en gardant ton coude près de ton corps et en contractant tes omoplates.',
    'Marque une pause en haut, puis abaisse lentement l\'haltère pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité, puis change de côté.',
  ],
  // 0294 dumbbell biceps curl
  ex_bicep_curl_dumbbell: [
    'Tiens-toi bien droit avec un haltère dans chaque main, les paumes tournées vers l\'avant et les bras complètement tendus.',
    'En gardant le haut des bras immobile, expire et fléchis les poids en contractant tes biceps.',
    'Continue à lever les poids jusqu\'à ce que tes biceps soient complètement contractés et que les haltères soient à hauteur d\'épaule.',
    'Maintiens la position contractée pendant une brève pause en contractant tes biceps.',
    'Inspire et commence lentement à abaisser les haltères jusqu\'à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0313 dumbbell hammer curl
  ex_hammer_curl_dumbbell: [
    'Tiens-toi bien droit avec un haltère dans chaque main, les paumes tournées vers ton torse.',
    'Garde tes coudes près de ton torse et tourne les paumes de tes mains jusqu\'à ce qu\'elles soient tournées vers l\'avant.',
    'Ce sera ta position de départ.',
    'Maintenant, en gardant le haut des bras immobile, expire et enroule les poids en contractant tes biceps.',
    'Continue à lever les poids jusqu\'à ce que tes biceps soient complètement contractés et que les haltères soient à hauteur d\'épaule.',
    'Maintiens la position contractée pendant une brève pause en contractant tes biceps.',
    'Ensuite, inspire et commence lentement à abaisser les haltères vers la position de départ.',
    'Répète le nombre de répétitions recommandé.',
  ],
  // 0297 dumbbell concentration curl
  ex_concentration_curl_dumbbell: [
    'Assieds-toi sur un banc, les jambes écartées et un haltère dans une main, en posant ton coude sur l\'intérieur de ta cuisse.',
    'Étends complètement ton bras et tiens l\'haltère avec une prise en supination.',
    'En gardant le haut du bras immobile, expire et fléchis le poids vers ton épaule en contractant tes biceps.',
    'Continue à lever l\'haltère jusqu\'à ce que ton biceps soit complètement contracté et que l\'haltère soit à hauteur d\'épaule.',
    'Maintiens la position contractée pendant une brève pause en contractant tes biceps.',
    'Inspire et abaisse lentement l\'haltère jusqu\'à la position de départ.',
    'Répète le nombre de répétitions souhaité, puis change de bras.',
  ],
  // 0333 dumbbell kickback
  ex_tricep_kickback_dumbbell: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules et tiens un haltère dans chaque main.',
    'Fléchis légèrement les genoux et bascule vers l\'avant au niveau des hanches en gardant le dos droit.',
    'Amène tes bras près de tes côtés, tes coudes fléchis à un angle de 90 degrés.',
    'Étends les bras droit vers l\'arrière, en contractant tes triceps en haut du mouvement.',
    'Marque une pause, puis abaisse lentement les haltères jusqu\'à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 2188 dumbbell seated triceps extension
  ex_tricep_overhead_extension_dumbbell: [
    'Assieds-toi sur un banc, le dos droit et les pieds à plat sur le sol.',
    'Tiens un haltère des deux mains et étends les bras droit au-dessus de ta tête.',
    'Plie tes coudes et abaisse l\'haltère derrière ta tête en gardant le haut de tes bras près de tes oreilles.',
    'Marque une pause, puis tends tes bras et reviens à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0336 dumbbell lunge
  ex_lunges_dumbbell: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules, en tenant un haltère dans chaque main.',
    'Fais un pas en avant avec le pied droit, en abaissant ton corps en position de fente.',
    'Garde le dos droit et la poitrine relevée pendant que tu abaisses ton corps.',
    'Pousse à travers ton talon droit pour revenir à la position de départ.',
    'Répète avec ta jambe gauche.',
    'Alterne les jambes pour le nombre de répétitions souhaité.',
  ],
  // 0410 dumbbell single leg split squat
  ex_bulgarian_split_squat_dumbbell: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules, en tenant un haltère dans chaque main.',
    'Fais un pas en avant avec un pied et positionne tes pieds de sorte que le pied avant soit à plat sur le sol et le pied arrière surélevé sur un banc ou une marche.',
    'Abaisse ton corps en fléchissant ton genou et ta hanche avant, en gardant ton genou arrière légèrement fléchi et ton talon arrière décollé du sol.',
    'Continue à descendre jusqu\'à ce que ta cuisse avant soit parallèle au sol, puis pousse sur ton talon avant pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité, puis change de jambe et recommence.',
  ],
  // 2137 dumbbell arnold press
  ex_arnold_press_dumbbell: [
    'Assieds-toi sur un banc avec dossier et tiens un haltère dans chaque main à hauteur d\'épaule, paumes tournées vers ton corps et coudes fléchis.',
    'Pousse les haltères vers le haut jusqu\'à ce que tes bras soient complètement tendus et tes paumes tournées vers l\'avant.',
    'Tourne tes poignets pendant que tu soulèves, de sorte que tes paumes soient tournées vers l\'avant en haut du mouvement.',
    'Marque une pause en haut, puis abaisse lentement les haltères pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0308 dumbbell fly
  ex_chest_fly_dumbbell: [
    'Allonge-toi à plat sur un banc avec un haltère dans chaque main, les paumes se faisant face.',
    'Étends les bras droit au-dessus de la poitrine, avec une légère flexion dans les coudes.',
    'En gardant une légère flexion des coudes, abaisse les bras sur les côtés en un large arc jusqu\'à ressentir un étirement dans la poitrine.',
    'Marque une pause, puis inverse le mouvement et ramène les haltères vers le haut jusqu\'à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0439 dumbbell zottman curl
  ex_zottman_curl_dumbbell: [
    'Tiens-toi bien droit avec un haltère dans chaque main, les paumes tournées vers ton corps.',
    'Garde tes coudes près de ton torse et tourne tes paumes vers l\'avant.',
    'Enroule les haltères jusqu\'à tes épaules tout en gardant tes bras immobiles.',
    'En haut du mouvement, tourne tes poignets pour que tes paumes soient tournées vers l\'extérieur de ton corps.',
    'Abaisse lentement les haltères vers la position de départ, en tournant tes paumes de nouveau vers ton corps.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0739 sled 45° leg press
  ex_leg_press_machine: [
    'Règle le siège et le repose-pieds de la machine à traîneau dans une position confortable.',
    'Assieds-toi sur la machine à traîneau, le dos contre le dossier et les pieds écartés à la largeur des épaules sur la plaque de pied.',
    'Saisis les poignées sur les côtés du siège pour te stabiliser.',
    'Pousse le repose-pieds loin de ton corps en étendant tes jambes, en gardant tes talons sur le repose-pieds.',
    'Continue à pousser jusqu\'à ce que tes jambes soient presque complètement tendues, mais sans verrouiller tes genoux.',
    'Marque une pause en haut du mouvement, puis abaisse lentement la plateforme vers ton corps en fléchissant tes genoux.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0585 lever leg extension
  ex_leg_extension_machine: [
    'Règle la hauteur du siège et le dossier de la machine pour les adapter à ton corps.',
    'Assieds-toi sur la machine, le dos contre le dossier et les pieds sur le coussinet de pied.',
    'Saisis les poignées ou les barres latérales pour te stabiliser.',
    'Étends tes jambes vers l\'avant en tendant les genoux, en soulevant le poids.',
    'Marque une pause en haut, puis abaisse lentement le poids pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0586 lever lying leg curl
  ex_leg_curl_machine: [
    'Règle la machine pour l\'adapter à ton corps et sélectionne le poids souhaité.',
    'Allonge-toi face vers le bas sur la machine, les jambes droites et les talons contre le levier rembourré.',
    'Saisis les poignées ou les côtés de la machine pour te stabiliser.',
    'En gardant le haut de ton corps immobile, expire et fléchis tes jambes le plus loin possible sans soulever tes hanches du coussin.',
    'Maintiens la position contractée pendant une brève pause en contractant tes ischio-jambiers.',
    'Inspire et abaisse lentement le levier jusqu\'à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0599 lever seated leg curl
  ex_seated_leg_curl_machine: [
    'Règle la machine pour l\'adapter à ton corps et assieds-toi dessus, le dos contre le dossier.',
    'Place le bas de tes jambes sous le levier rembourré, juste au-dessus de tes chevilles.',
    'Saisis les poignées sur les côtés de la machine pour te soutenir.',
    'En gardant le haut de tes jambes immobile, expire et fléchis tes jambes vers le haut aussi loin que possible.',
    'Maintiens la position contractée pendant une brève pause en contractant tes ischio-jambiers.',
    'Inspire et abaisse lentement le levier jusqu\'à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0597 lever seated hip abduction
  ex_hip_abduction_machine: [
    'Règle la hauteur du siège de sorte que tes genoux forment un angle de 90 degrés.',
    'Assieds-toi sur la machine, le dos contre le dossier et les pieds sur les repose-pieds.',
    'Place tes mains sur les poignées latérales pour plus de stabilité.',
    'Sollicite tes abducteurs et écarte lentement tes jambes, en les éloignant de la ligne médiane de ton corps.',
    'Marque une pause à la fin du mouvement, puis rapproche lentement tes jambes l\'une de l\'autre pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0198 cable pulldown
  ex_lat_pulldown_machine: [
    'Règle la machine de tirage à câble de sorte que le siège soit à une hauteur confortable et que la cale-genoux soit bien fixée.',
    'Assieds-toi sur le siège, le dos droit et les pieds à plat sur le sol.',
    'Saisis la barre du câble avec une prise en pronation, un peu plus large que la largeur des épaules.',
    'Penche-toi légèrement en arrière et gaine ta sangle abdominale.',
    'Tire la barre du câble vers ta poitrine, en contractant tes omoplates.',
    'Marque une pause en bas du mouvement, puis relâche lentement la barre jusqu\'à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 1350 lever seated row
  ex_seated_row_machine: [
    'Règle la hauteur du siège et les repose-pieds dans une position confortable.',
    'Assieds-toi sur la machine, la poitrine contre le coussinet et les pieds sur les repose-pieds.',
    'Saisis les poignées avec une prise en pronation, écartées à la largeur des épaules.',
    'Garde le dos droit et ta sangle abdominale gainée.',
    'Tire les poignées vers ton corps en contractant tes omoplates l\'une vers l\'autre.',
    'Marque une pause au sommet du mouvement.',
    'Relâche lentement les poignées et reviens à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0577 lever chest press
  ex_chest_press_machine: [
    'Règle la hauteur du siège et installe-toi sur la machine, le dos bien à plat contre le coussin.',
    'Saisis les poignées avec une prise en pronation et place tes coudes à un angle de 90 degrés.',
    'Pousse les poignées vers l\'avant jusqu\'à ce que tes bras soient complètement tendus, en expirant pendant le mouvement.',
    'Marque une brève pause à la fin du mouvement, puis reviens lentement à la position de départ en inspirant.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0603 lever shoulder press
  ex_shoulder_press_machine: [
    'Règle la hauteur du siège et installe-toi sur la machine, le dos contre le dossier.',
    'Saisis les poignées avec une prise en pronation et place tes mains à hauteur des épaules.',
    'Pousse les poignées vers le haut jusqu\'à ce que tes bras soient complètement tendus, mais ne verrouille pas tes coudes.',
    'Marque une pause en haut, puis abaisse lentement les poignées pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0596 lever seated fly
  ex_pec_deck_machine: [
    'Règle la hauteur du siège et installe-toi sur la machine, le dos contre le coussin.',
    'Saisis les poignées avec une prise pronation et garde les coudes légèrement fléchis.',
    'Expire et pousse les poignées vers l\'avant, en les rapprochant devant ta poitrine.',
    'Marque une pause, en contractant les muscles de ta poitrine.',
    'Inspire et reviens lentement à la position de départ, en laissant tes muscles pectoraux s\'étirer.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0227 cable standing fly
  ex_cable_fly_machine: [
    'Fixe les poignées aux câbles à hauteur de la poitrine.',
    'Tiens-toi debout, les pieds écartés à la largeur des épaules, dos à la machine à câble.',
    'Saisis les poignées avec une prise en pronation, les paumes tournées vers l\'avant.',
    'Avance légèrement pour créer de la tension dans les câbles.',
    'Garde ta sangle abdominale gainée et le dos droit tout au long de l\'exercice.',
    'Avec une légère flexion dans tes coudes, ramène lentement tes bras vers l\'avant et l\'un contre l\'autre devant ta poitrine.',
    'Contracte les muscles de ta poitrine au sommet du mouvement.',
    'Inverse lentement le mouvement, en ramenant les bras à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0861 cable seated row
  ex_cable_row_machine: [
    'Assieds-toi sur la machine de tirage horizontal, les pieds à plat sur les repose-pieds et les genoux légèrement fléchis.',
    'Saisis les poignées avec une prise en pronation, en gardant le dos droit et les épaules relâchées.',
    'Tire les poignées vers ton corps en contractant tes omoplates l\'une vers l\'autre.',
    'Marque une pause au sommet du mouvement, puis relâche lentement les poignées pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // Gros Monsieur
  ex_face_pull_machine: [
    'Poulie haute avec une corde, prise paumes face à face.',
    'Tirez la corde vers le visage en écartant les mains et en montant les coudes.',
    'Serrez les omoplates, puis revenez lentement.',
  ],
  // 2285 lever pullover
  ex_pullover_machine: [
    'Règle le siège et les poignées de la machine à levier dans une position confortable.',
    'Assieds-toi sur la machine, le dos contre le coussinet, et saisis les poignées en prise pronation.',
    'Garde tes bras légèrement fléchis et ta sangle abdominale gainée.',
    'Tire lentement les poignées vers ta poitrine, en contractant tes grands dorsaux.',
    'Marque une pause au sommet de la contraction, puis reviens lentement à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0868 cable curl
  ex_cable_curl_machine: [
    'Tiens-toi face à la machine à câble, les pieds écartés à la largeur des épaules.',
    'Saisis la poignée du câble avec une prise en supination, les paumes tournées vers le haut.',
    'Garde tes coudes près de tes flancs et le haut de tes bras immobile.',
    'Expire et remonte l\'accessoire du câble vers tes épaules, en contractant tes biceps.',
    'Marque une pause en haut du mouvement, en contractant tes biceps.',
    'Inspire et abaisse lentement l\'accessoire du câble jusqu\'à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0201 cable pushdown
  ex_tricep_pushdown_machine: [
    'Fixe une barre droite à une machine à câble à poulie haute.',
    'Tiens-toi face à la machine, les pieds écartés à la largeur des épaules et les genoux légèrement fléchis.',
    'Saisis la barre avec une prise en pronation, les mains écartées à la largeur des épaules.',
    'Garde tes coudes près de tes flancs et le haut de tes bras immobile.',
    'Expire et pousse la barre vers le bas jusqu\'à ce que tes coudes soient complètement tendus.',
    'Marque une pause, puis inspire et ramène lentement la barre à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0200 cable pushdown (with rope attachment)
  ex_tricep_rope_pushdown_machine: [
    'Fixe une corde à une poulie haute sur une machine à câble.',
    'Tiens-toi face à la machine, les pieds écartés à la largeur des épaules et les genoux légèrement fléchis.',
    'Saisis la corde avec une prise en pronation, les paumes tournées l\'une vers l\'autre.',
    'Garde tes coudes près de tes flancs et le haut de tes bras immobile tout au long de l\'exercice.',
    'Expire et pousse la corde vers le bas en étendant tes coudes jusqu\'à ce que tes bras soient complètement tendus.',
    'Marque une pause, puis inspire et reviens lentement à la position de départ en laissant tes coudes fléchir.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 1429 wide grip pull-up
  ex_pullup_wide: [
    'Suspends-toi à une barre de traction, les paumes tournées vers l\'extérieur et les mains plus écartées que la largeur des épaules.',
    'Gaine ta sangle abdominale et resserre tes omoplates.',
    'Tire ton corps vers le haut en direction de la barre jusqu\'à ce que ton menton dépasse la barre.',
    'Abaisse ton corps jusqu\'à la position de départ avec contrôle.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // Gros Monsieur
  ex_pullup_narrow: [
    'Suspendez-vous à la barre, bras tendus, épaules abaissées.',
    'Tirez les coudes vers les hanches jusqu\'à amener le menton au-dessus de la barre, sans élan.',
    'Redescendez en contrôlant jusqu\'à l\'extension complète.',
  ],
  // 0651 pull up (neutral grip)
  ex_pullup_neutral: [
    'Suspends-toi à une barre de traction avec une prise neutre (paumes tournées l\'une vers l\'autre) et les bras complètement étendus.',
    'Gaine ta sangle abdominale et resserre tes omoplates.',
    'Tire ton corps vers le haut en direction de la barre en fléchissant tes coudes et en les entraînant vers le bas en direction de tes hanches.',
    'Continue à tirer jusqu\'à ce que ton menton soit au-dessus de la barre.',
    'Marque une pause en haut, puis abaisse lentement ton corps pour revenir à la position de départ avec contrôle.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0251 chest dip
  ex_dips: [
    'Positionne-toi sur des barres parallèles, les bras complètement tendus et le corps droit.',
    'Abaisse ton corps en fléchissant tes coudes jusqu\'à ce que tes épaules soient sous tes coudes.',
    'Repousse-toi vers le haut jusqu\'à la position de départ en tendant tes bras.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0814 triceps dip
  ex_dips_bench: [
    'Assieds-toi au bord d\'un banc ou d\'une chaise, les mains agrippant le bord, doigts pointant vers l\'avant.',
    'Fais glisser tes fesses hors du banc, en soutenant ton poids avec tes mains.',
    'Plie tes coudes et abaisse ton corps vers le sol en gardant ton dos près du banc.',
    'Marque une pause en bas, puis pousse-toi vers le haut jusqu\'à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0662 push-up
  ex_pushup: [
    'Commence en position de planche haute, les mains un peu plus écartées que la largeur des épaules et les pieds joints.',
    'Gaine ta sangle abdominale et abaisse ton corps vers le sol en pliant tes coudes, en gardant ton corps en ligne droite.',
    'Marque une pause lorsque ta poitrine est juste au-dessus du sol, puis repousse-toi vers le haut pour revenir à la position de départ en tendant tes bras.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0279 decline push-up
  ex_pushup_decline: [
    'Place tes mains au sol légèrement plus écartées que la largeur des épaules, avec tes pieds surélevés sur une surface stable.',
    'Garde ton corps bien aligné de la tête aux pieds, en gainant ta sangle abdominale.',
    'Abaisse ta poitrine vers le sol en fléchissant les coudes, en les gardant près de ton corps.',
    'Pousse à travers tes paumes pour étendre tes bras et revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0493 incline push-up
  ex_pushup_incline: [
    'Place tes mains sur une surface surélevée, comme un banc ou une marche, légèrement plus écartées que la largeur des épaules.',
    'Étends tes jambes derrière toi, en appui sur la pointe des pieds, en formant une ligne droite de ta tête à tes talons.',
    'Abaisse ta poitrine vers la surface surélevée en fléchissant les coudes, en gardant ton corps aligné.',
    'Marque une pause en bas, puis pousse-toi vers le haut jusqu\'à la position de départ en tendant tes bras.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // Gros Monsieur
  ex_plank_bodyweight: [
    'En appui sur les avant-bras et les pointes de pieds, coudes sous les épaules.',
    'Gardez le corps aligné de la tête aux talons, abdominaux et fessiers serrés.',
    'Arrêtez dès que le bassin s\'affaisse ou remonte.',
  ],
  // Gros Monsieur
  ex_side_plank_bodyweight: [
    'Allongé sur le côté, en appui sur un avant-bras, coude sous l\'épaule, pieds l\'un sur l\'autre.',
    'Décollez le bassin pour aligner épaules, hanches et chevilles.',
    'Tenez sans laisser la hanche redescendre.',
  ],
  // 0274 crunch floor
  ex_crunch: [
    'Allonge-toi sur le dos, les genoux fléchis et les pieds à plat au sol.',
    'Place tes mains derrière ta tête avec tes coudes pointés vers l\'extérieur.',
    'Gaine tes abdominaux et décolle tes épaules du sol, en t\'enroulant vers l\'avant en direction de tes genoux.',
    'Marque une pause en haut, puis abaisse lentement tes épaules pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0003 air bike
  ex_bicycle_crunch: [
    'Allonge-toi sur le dos, les mains placées derrière la tête.',
    'Décolle tes jambes du sol et fléchis tes genoux à un angle de 90 degrés.',
    'Amène ton coude droit vers ton genou gauche tout en tendant simultanément ta jambe droite.',
    'Reviens à la position de départ et répète le mouvement du côté opposé, en amenant ton coude gauche vers ton genou droit tout en tendant ta jambe gauche.',
    'Continue à alterner les côtés dans un mouvement de pédalage pour le nombre de répétitions souhaité.',
  ],
  // 0620 lying leg raise flat bench
  ex_leg_raise: [
    'Allonge-toi à plat sur un banc plat, le dos plaqué contre lui.',
    'Place tes mains sous tes fessiers pour te soutenir.',
    'Garde les jambes tendues et serrées, et lève-les vers le plafond.',
    'Marque une pause en haut, puis abaisse lentement tes jambes pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0857 wheel rollerout
  ex_ab_wheel: [
    'Mets-toi à genoux au sol et place la roue abdominale devant toi.',
    'Place tes mains sur les poignées de la roue abdominale et étends tes bras droit devant toi.',
    'Gaine tes muscles abdominaux et fais rouler lentement la roue vers l\'avant, en gardant le dos droit et les abdominaux contractés.',
    'Continue à rouler vers l\'avant jusqu\'à ce que ton corps soit complètement étendu et que tes bras soient au-dessus de ta tête.',
    'Marque une pause, puis fais rouler lentement la roue vers tes genoux, en gardant le contrôle et en gainant tes abdominaux.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 1160 burpee
  ex_burpees: [
    'Commence en position debout, les pieds écartés à la largeur des épaules.',
    'Abaisse ton corps en position de squat en fléchissant tes genoux et en plaçant tes mains sur le sol devant toi.',
    'Renvoie tes pieds vers l\'arrière en position de pompe.',
    'Effectue une pompe, en gardant ton corps aligné.',
    'Ramène tes pieds en sautant en position de squat.',
    'Saute vers le haut de manière explosive, en tendant les bras au-dessus de ta tête.',
    'Atterris en douceur et redescends immédiatement en position de squat pour commencer la répétition suivante.',
  ],
  // 0630 mountain climber
  ex_mountain_climbers: [
    'Commence en position de planche haute, les mains directement sous les épaules et le corps bien aligné.',
    'Gaine ta sangle abdominale et amène ton genou droit vers ta poitrine, puis change rapidement et amène ton genou gauche vers ta poitrine.',
    'Continue à alterner les jambes dans un mouvement de course en gardant tes hanches basses et ta sangle abdominale gainée.',
    'Maintiens un rythme régulier et respire de façon régulière pendant tout l\'exercice.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // Gros Monsieur
  ex_squat_bodyweight: [
    'Pieds à la largeur des épaules, bras tendus devant vous pour l\'équilibre.',
    'Descendez en poussant les hanches en arrière, talons au sol, jusqu\'à ce que les cuisses soient au moins à l\'horizontale.',
    'Remontez sans verrouiller brutalement les genoux.',
  ],
  // 3470 forward lunge (male)
  ex_lunges_bodyweight: [
    'Tiens-toi les pieds écartés à la largeur des hanches et les mains sur les hanches.',
    'Fais un grand pas en avant avec le pied droit, en abaissant ton corps en position de fente.',
    'Fléchis ton genou droit à environ 90 degrés en gardant ton genou aligné avec ta cheville.',
    'Pousse sur ton pied droit et reviens à la position de départ.',
    'Répète avec ta jambe gauche, en alternant les côtés pour le nombre de répétitions souhaité.',
  ],
  // 0798 stationary bike walk
  ex_stationary_bike_cardio: [
    'Règle la hauteur et la position du siège sur le vélo stationnaire pour garantir un bon alignement.',
    'Place tes pieds sur les pédales et fixe-les avec les sangles si elles sont disponibles.',
    'Commence à pédaler à un rythme confortable, en gardant le dos droit et la sangle abdominale gainée.',
    'Maintiens un rythme régulier et augmente le niveau de résistance si tu le souhaites.',
    'Continue à pédaler pendant la durée souhaitée de ta séance de cardio.',
    'Récupère en réduisant progressivement ton rythme et ton niveau de résistance.',
    'Étire les muscles de tes jambes après l\'entraînement pour éviter les raideurs et favoriser la récupération.',
  ],
  // 2141 walk elliptical cross trainer
  ex_elliptical_cardio: [
    'Règle le niveau de résistance et l\'inclinaison du vélo elliptique selon tes réglages souhaités.',
    'Monte sur les pédales de la machine et saisis légèrement les poignées.',
    'Commence par pousser avec tes pieds et tirer les poignées vers ton corps.',
    'Continue ce mouvement en alternant entre pousser et tirer, pour simuler une marche ou une course.',
    'Maintiens un rythme régulier et garde ta sangle abdominale gainée pendant tout l\'exercice.',
    'Continue pendant la durée souhaitée de ta séance de cardio.',
    'Diminue progressivement l\'intensité et la vitesse de la machine avant de descendre.',
  ],
  // 2612 jump rope
  ex_jump_rope_cardio: [
    'Tiens les poignées de la corde à sauter avec tes mains, les paumes tournées vers l\'intérieur.',
    'Tiens-toi debout, les pieds écartés à la largeur des épaules et les genoux légèrement fléchis.',
    'Fais passer la corde au-dessus de ta tête et saute par-dessus lorsqu\'elle arrive vers tes pieds.',
    'Atterris en douceur sur la pointe des pieds et répète le saut lorsque la corde revient.',
    'Continue à sauter pendant la durée ou le nombre de répétitions souhaité.',
  ],
  // Gros Monsieur
  ex_plank_duration: [
    'En appui sur les avant-bras et les pointes de pieds, coudes sous les épaules.',
    'Gardez le corps aligné de la tête aux talons, abdominaux et fessiers serrés.',
    'Arrêtez dès que le bassin s\'affaisse ou remonte.',
  ],
  // Gros Monsieur
  ex_side_plank_left_duration: [
    'Allongé sur le côté, en appui sur un avant-bras, coude sous l\'épaule, pieds l\'un sur l\'autre.',
    'Décollez le bassin pour aligner épaules, hanches et chevilles.',
    'Tenez sans laisser la hanche redescendre.',
  ],
  // Gros Monsieur
  ex_side_plank_right_duration: [
    'Allongé sur le côté, en appui sur un avant-bras, coude sous l\'épaule, pieds l\'un sur l\'autre.',
    'Décollez le bassin pour aligner épaules, hanches et chevilles.',
    'Tenez sans laisser la hanche redescendre.',
  ],
  // 1457 barbell standing wide military press
  ex_overhead_press_barbell: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules et tiens la barre en prise pronation, légèrement plus large que la largeur des épaules.',
    'Soulève la barre à hauteur des épaules, en gardant tes coudes légèrement devant la barre.',
    'Développe la barre au-dessus de ta tête, en tendant complètement tes bras.',
    'Abaisse la barre à hauteur des épaules et répète pour le nombre de répétitions souhaité.',
  ],
  // 0091 barbell seated overhead press
  ex_seated_overhead_press_barbell: [
    'Assieds-toi sur un banc, le dos droit et les pieds à plat sur le sol.',
    'Tiens la barre en prise pronation, un peu plus écartée que la largeur des épaules.',
    'Soulève la barre du rack et amène-la à hauteur des épaules, les coudes fléchis et les paumes tournées vers l\'avant.',
    'Développe la barre au-dessus de ta tête en tendant complètement tes bras.',
    'Marque une pause en haut, puis abaisse lentement la barre à hauteur des épaules.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0122 barbell wide bench press
  ex_bench_press_wide_grip_barbell: [
    'Allonge-toi à plat sur un banc, les pieds à plat au sol et le dos plaqué contre le banc.',
    'Saisis la barre avec une prise large, un peu plus large que la largeur des épaules.',
    'Soulève la barre du rack et maintiens-la directement au-dessus de ta poitrine, les bras complètement tendus.',
    'Abaisse lentement la barre vers ta poitrine, en gardant tes coudes légèrement écartés.',
    'Marque une pause lorsque la barre touche ta poitrine, puis repousse-la vers le haut pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0069 barbell overhead squat
  ex_overhead_squat_barbell: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules et les orteils légèrement tournés vers l\'extérieur.',
    'Tiens la barre en prise large, en la positionnant au-dessus de la tête, les bras complètement étendus.',
    'Gaine ta sangle abdominale et abaisse ton corps en position de squat, en gardant ta poitrine relevée et tes genoux alignés au-dessus de tes orteils.',
    'Marque une pause en bas, puis pousse sur tes talons pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0127 barbell zercher squat
  ex_zercher_squat_barbell: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules et les orteils légèrement tournés vers l\'extérieur.',
    'Tiens la barre au creux de tes coudes, tes mains agrippant la barre pour la stabilité.',
    'Gaine ta sangle abdominale et garde ta poitrine relevée pendant que tu abaisses tes hanches vers l\'arrière et le bas en position de squat.',
    'Garde les genoux alignés avec les orteils et le poids dans les talons.',
    'Marque une pause en bas du squat, puis pousse sur tes talons pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0054 barbell lunge
  ex_lunge_barbell: [
    'Commence debout, les pieds écartés à la largeur des épaules et une barre posée sur le haut du dos.',
    'Fais un pas en avant avec le pied droit, en gardant le torse bien droit.',
    'Abaisse ton corps en fléchissant ton genou droit jusqu\'à ce que ta cuisse soit parallèle au sol.',
    'Pousse à travers ton talon droit pour revenir à la position de départ.',
    'Répète avec ta jambe gauche, en alternant les jambes pour le nombre de répétitions souhaité.',
  ],
  // 0116 barbell straight leg deadlift
  ex_stiff_leg_deadlift_barbell: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules et les orteils pointés vers l\'avant.',
    'Tiens la barre en prise pronation, les mains un peu plus écartées que la largeur des épaules.',
    'Fléchis tes hanches et abaisse la barre vers le sol en gardant ton dos droit et tes genoux légèrement fléchis.',
    'Abaisse la barre jusqu\'à ce que tu ressentes un étirement dans tes ischio-jambiers.',
    'Contracte tes ischio-jambiers et tes fessiers pour ramener la barre vers le haut en position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0074 barbell rack pull
  ex_rack_pull_barbell: [
    'Installe une barre sur un rack à hauteur de genou.',
    'Tiens-toi debout, les pieds écartés à la largeur des épaules, les orteils légèrement tournés vers l\'extérieur.',
    'Fléchis les hanches et les genoux pour descendre et saisis la barre en prise pronation, les mains écartées à la largeur des épaules.',
    'Gaine ta sangle abdominale et soulève la barre en étendant tes hanches et tes genoux, en ramenant tes épaules en arrière et en contractant tes fessiers en haut.',
    'Abaisse la barre jusqu\'à la position de départ en fléchissant les hanches et les genoux.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0811 trap bar deadlift
  ex_trap_bar_deadlift: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules et la barre trap au sol devant toi.',
    'Fléchis les hanches et les genoux pour descendre et saisis les poignées de la barre trap en prise pronation.',
    'Garde le dos droit et la poitrine relevée pendant que tu commences à soulever la barre trap du sol en étendant tes hanches et tes genoux.',
    'En soulevant, concentre-toi sur la poussée dans tes talons et contracte tes fessiers en haut du mouvement.',
    'Abaisse la barre trap jusqu\'au sol en fléchissant les hanches et les genoux, en gardant ton dos droit tout au long du mouvement.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0118 barbell reverse grip bent over row
  ex_bent_over_row_underhand_barbell: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules et les genoux légèrement fléchis.',
    'Tiens une barre avec une prise en pronation, les paumes tournées vers le bas, et les mains légèrement plus écartées que la largeur des épaules.',
    'Penche-toi vers l\'avant au niveau des hanches en gardant ton dos droit et ta poitrine haute, jusqu\'à ce que ton torse soit presque parallèle au sol.',
    'Tire la barre vers le bas de ta poitrine, en contractant tes omoplates.',
    'Marque une pause en haut, puis abaisse lentement la barre pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0095 barbell shrug
  ex_shrug_barbell: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules et tiens une barre devant toi en prise pronation.',
    'Garde tes bras tendus et ton dos droit tout au long de l\'exercice.',
    'Monte tes épaules vers tes oreilles aussi haut que possible, en contractant tes trapèzes en haut.',
    'Maintiens un moment, puis abaisse lentement tes épaules jusqu\'à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0041 barbell front raise
  ex_front_raise_barbell: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules et tiens une barre devant tes cuisses en prise pronation.',
    'Garde tes bras tendus et lève la barre vers l\'avant et vers le haut jusqu\'à ce qu\'elle atteigne le niveau des épaules.',
    'Marque une pause en haut, puis abaisse lentement la barre pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0070 barbell preacher curl
  ex_preacher_curl_barbell: [
    'Assieds-toi sur un banc à prêcheur, le haut de tes bras posé sur le coussin et ta poitrine contre le support.',
    'Saisis la barre avec une prise en supination, un peu plus large que la largeur des épaules.',
    'En gardant le haut des bras immobile, expire et fléchis la barre vers tes épaules.',
    'Marque une pause en haut, en contractant tes biceps.',
    'Inspire et abaisse lentement la barre jusqu\'à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0080 barbell reverse curl
  ex_reverse_curl_barbell: [
    'Tiens-toi bien droit, les pieds écartés à la largeur des épaules, et tiens une barre en prise pronation, les paumes tournées vers le bas.',
    'Garde le haut des bras immobile et expire en fléchissant la barre vers le haut, en contractant tes biceps.',
    'Continue à lever la barre jusqu\'à ce que tes biceps soient complètement contractés et que la barre soit à hauteur d\'épaule.',
    'Maintiens la position contractée pendant une brève pause en contractant tes biceps.',
    'Inspire pendant que tu abaisses lentement la barre jusqu\'à la position de départ, en gardant le haut de tes bras immobile.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0126 barbell wrist curl
  ex_wrist_curl_barbell: [
    'Assieds-toi sur un banc, les pieds à plat sur le sol et tes avant-bras posés sur tes cuisses, en tenant une barre avec une prise en supination.',
    'Laisse la barre rouler jusqu\'au bout de tes doigts en gardant tes poignets droits.',
    'Enroule lentement la barre vers tes avant-bras en fléchissant les poignets.',
    'Marque une pause en haut, puis abaisse lentement la barre pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0092 barbell seated overhead triceps extension
  ex_triceps_extension_barbell: [
    'Assieds-toi sur un banc, le dos droit et les pieds à plat sur le sol.',
    'Tiens une barre avec une prise en pronation, les mains écartées à la largeur des épaules, et lève-la au-dessus de ta tête.',
    'Abaisse la barre derrière ta tête en fléchissant tes coudes, en gardant le haut de tes bras près de ta tête.',
    'Marque une pause, puis étends tes bras pour ramener la barre vers le haut à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 1372 barbell standing calf raise
  ex_standing_calf_raise_barbell: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules et place une barre en travers du haut de ton dos.',
    'Lève tes talons du sol aussi haut que possible en utilisant uniquement la pointe des pieds.',
    'Marque une pause en haut, puis abaisse lentement tes talons pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 3305 barbell thruster
  ex_thruster_barbell: [
    'Commence debout, les pieds écartés à la largeur des épaules, en tenant une barre à hauteur des épaules en prise pronation.',
    'Descends en position de squat en fléchissant tes genoux et en poussant tes hanches vers l\'arrière.',
    'Une fois au bas du squat, pousse explosivement sur tes talons pour te relever tout en poussant simultanément la barre au-dessus de ta tête.',
    'Abaisse la barre à hauteur des épaules en redescendant en position de squat.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0648 power clean
  ex_power_clean: [
    'Commence avec la barre au sol devant toi, les pieds écartés à la largeur des épaules.',
    'Penche-toi et saisis la barre en prise pronation, légèrement plus large que la largeur des épaules.',
    'Garde le dos droit et la poitrine relevée pendant que tu soulèves la barre du sol, en étendant tes hanches et tes genoux.',
    'Lorsque la barre atteint le milieu de tes cuisses, tire-la vers le haut de façon explosive en haussant les épaules et en tirant tes coudes haut et vers les côtés.',
    'Lorsque la barre atteint son point le plus haut, glisse-toi rapidement en dessous en faisant pivoter tes coudes et en réceptionnant la barre sur tes épaules en position de front squat.',
    'Redresse-toi avec la barre, en étendant complètement les hanches et les genoux.',
    'Abaisse la barre jusqu\'à la position de départ, en gardant le contrôle du poids tout au long du mouvement.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0776 snatch pull
  ex_snatch_barbell: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules et la barre au sol devant toi.',
    'Fléchis les genoux et bascule au niveau des hanches pour descendre en position accroupie, en saisissant la barre en prise pronation.',
    'Garde le dos droit et la poitrine relevée pendant que tu pousses sur tes talons pour soulever la barre du sol, en étendant tes hanches et tes genoux.',
    'Lorsque la barre atteint la hauteur des hanches, tire-la vers le haut de façon explosive en haussant les épaules et en tirant tes coudes haut et vers les côtés.',
    'Lorsque la barre atteint son point le plus haut, glisse-toi rapidement en dessous en te tirant dans une position de squat profond.',
    'Réceptionne la barre au-dessus de ta tête avec les bras complètement tendus et les genoux fléchis.',
    'Redresse-toi en étendant les hanches et les genoux, en gardant la barre au-dessus de la tête.',
    'Abaisse la barre jusqu\'à la position de départ en inversant le mouvement.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0301 dumbbell decline bench press
  ex_decline_bench_press_dumbbell: [
    'Allonge-toi sur un banc décliné, les pieds bloqués et la tête plus basse que les hanches.',
    'Tiens un haltère dans chaque main et étends les bras droit au-dessus de ta poitrine, les paumes tournées vers l\'avant.',
    'Abaisse lentement les haltères sur les côtés de ta poitrine, en gardant tes coudes à un angle de 90 degrés.',
    'Repousse les haltères vers le haut jusqu\'à la position de départ en tendant complètement tes bras.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0319 dumbbell incline fly
  ex_incline_chest_fly_dumbbell: [
    'Règle un banc incliné à un angle de 45 degrés.',
    'Assieds-toi sur le banc avec un haltère dans chaque main, paumes tournées l\'une vers l\'autre.',
    'Allonge-toi sur le dos sur le banc et pousse les haltères vers le haut jusqu\'à la position de départ, directement au-dessus de ta poitrine.',
    'Abaisse les haltères sur les côtés en un large arc de cercle jusqu\'à ce que tu ressentes un étirement dans ta poitrine.',
    'Marque une pause, puis contracte tes muscles pectoraux pour ramener les haltères vers le haut jusqu\'à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0375 dumbbell pullover
  ex_pullover_dumbbell: [
    'Allonge-toi à plat sur un banc, la tête à une extrémité et les pieds au sol.',
    'Tiens un haltère des deux mains et étends les bras droit au-dessus de ta poitrine.',
    'En gardant une légère flexion des coudes, abaisse lentement l\'haltère derrière ta tête jusqu\'à ressentir un étirement dans la poitrine et les épaules.',
    'Marque une pause, puis ramène l\'haltère à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0383 dumbbell reverse fly
  ex_reverse_fly_dumbbell: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules et tiens un haltère dans chaque main.',
    'Fléchis légèrement les genoux et bascule vers l\'avant au niveau des hanches en gardant le dos droit.',
    'Étends les bras droit vers le bas devant toi, les paumes tournées l\'une vers l\'autre.',
    'En gardant une légère flexion des coudes, lève les bras sur les côtés jusqu\'à ce qu\'ils soient parallèles au sol.',
    'Marque une pause en haut, puis abaisse lentement tes bras pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0406 dumbbell shrug
  ex_shrug_dumbbell: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules et tiens un haltère dans chaque main, paumes tournées vers ton corps.',
    'Garde tes bras tendus et laisse les haltères pendre le long de tes flancs.',
    'Lève tes épaules aussi haut que possible, comme si tu essayais de toucher tes oreilles avec tes épaules.',
    'Maintiens la contraction une seconde, puis abaisse lentement tes épaules jusqu\'à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0437 dumbbell upright row
  ex_upright_row_dumbbell: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules, en tenant un haltère dans chaque main en prise pronation.',
    'Laisse les haltères pendre devant tes cuisses, les bras entièrement tendus.',
    'En gardant le dos droit et ta sangle abdominale gainée, expire et soulève les haltères droit vers ton menton, en menant avec tes coudes.',
    'Marque une pause en haut, puis inspire et abaisse lentement les haltères pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0327 dumbbell incline row
  ex_incline_row_dumbbell: [
    'Installe un banc incliné à un angle de 45 degrés.',
    'Saisis un haltère dans chaque main et assieds-toi sur le banc, la poitrine contre l\'inclinaison.',
    'Étends complètement tes bras, en laissant les haltères pendre droit vers le bas depuis tes épaules.',
    'Tire les haltères vers ta poitrine en contractant tes omoplates l\'une vers l\'autre.',
    'Marque une pause en haut, puis abaisse lentement les haltères pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0300 dumbbell deadlift
  ex_deadlift_dumbbell: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules, les orteils pointés vers l\'avant.',
    'Tiens un haltère dans chaque main, les paumes tournées vers ton corps, les bras étendus vers le bas.',
    'Fléchis tes hanches et tes genoux en abaissant les haltères vers le sol tout en gardant ton dos droit.',
    'Pousse à travers tes talons et étends tes hanches et tes genoux, en ramenant les haltères vers le haut jusqu\'à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0432 dumbbell stiff leg deadlift
  ex_stiff_leg_deadlift_dumbbell: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules, en tenant un haltère dans chaque main en prise pronation.',
    'En gardant le dos droit et ta sangle abdominale gainée, bascule au niveau des hanches et abaisse les haltères vers le sol, en permettant une légère flexion des genoux.',
    'Abaisse les haltères jusqu\'à ce que tu ressentes un étirement dans tes ischio-jambiers, puis contracte tes fessiers et pousse sur tes talons pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0413 dumbbell squat
  ex_squat_dumbbell: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules, en tenant un haltère dans chaque main le long du corps.',
    'En gardant la poitrine relevée et la sangle abdominale gainée, abaisse ton corps en fléchissant les genoux et les hanches, comme si tu t\'asseyais sur une chaise.',
    'Continue à descendre jusqu\'à ce que tes cuisses soient parallèles au sol, ou aussi bas que tu peux confortablement aller.',
    'Marque une pause en bas, puis pousse sur tes talons pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0417 dumbbell standing calf raise
  ex_standing_calf_raise_dumbbell: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules, en tenant un haltère dans chaque main.',
    'Lève tes talons du sol aussi haut que possible en utilisant tes mollets.',
    'Marque une pause en haut, puis abaisse lentement tes talons pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0318 dumbbell incline curl
  ex_incline_curl_dumbbell: [
    'Règle un banc incliné à un angle de 45 degrés et assieds-toi dessus avec un haltère dans chaque main, paumes tournées vers l\'avant.',
    'Pose le haut de tes bras sur le banc incliné et laisse tes coudes pendre vers le bas, en étendant complètement tes bras.',
    'En gardant le haut des bras immobile, expire et fléchis les poids en contractant tes biceps.',
    'Continue à lever les haltères jusqu\'à ce que tes biceps soient complètement contractés et que les haltères soient à hauteur d\'épaule.',
    'Maintiens la position contractée pendant une brève pause en contractant tes biceps.',
    'Inspire et commence lentement à abaisser les haltères jusqu\'à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0372 dumbbell preacher curl
  ex_preacher_curl_dumbbell: [
    'Assieds-toi sur un banc à prêcheur, le haut de tes bras posé sur le coussin et ta poitrine contre celui-ci.',
    'Tiens un haltère dans chaque main, les paumes tournées vers le haut et les bras complètement étendus.',
    'En gardant le haut des bras immobile, expire et fléchis les poids en contractant tes biceps.',
    'Continue à lever les haltères jusqu\'à ce que tes biceps soient complètement contractés et que les haltères soient à hauteur d\'épaule.',
    'Maintiens la position contractée pendant une brève pause en contractant tes biceps.',
    'Inspire et commence lentement à abaisser les haltères jusqu\'à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0382 dumbbell revers grip biceps curl
  ex_reverse_curl_dumbbell: [
    'Tiens-toi bien droit avec un haltère dans chaque main, les paumes tournées vers le bas et les bras complètement tendus.',
    'En gardant le haut des bras immobile, expire et fléchis les poids en contractant tes biceps.',
    'Continue à lever les poids jusqu\'à ce que tes biceps soient complètement contractés et que les haltères soient à hauteur d\'épaule.',
    'Maintiens la position contractée pendant une brève pause en contractant tes biceps.',
    'Inspire et commence lentement à abaisser les haltères jusqu\'à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0401 dumbbell seated palms up wrist curl
  ex_seated_palms_up_wrist_curl_dumbbell: [
    'Assieds-toi sur un banc, les pieds à plat sur le sol, et tiens un haltère dans chaque main, paumes tournées vers le haut.',
    'Pose tes avant-bras sur tes cuisses, en laissant tes poignets dépasser du bord.',
    'Enroule lentement tes poignets vers le haut, en contractant tes avant-bras en haut du mouvement.',
    'Marque une pause, puis abaisse tes poignets jusqu\'à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0351 dumbbell lying triceps extension
  ex_skullcrusher_dumbbell: [
    'Allonge-toi à plat sur un banc avec un haltère dans chaque main, les paumes se faisant face.',
    'Étends les bras droit au-dessus de la poitrine, en gardant les coudes près du corps.',
    'Abaisse les haltères vers ton front, en fléchissant tes coudes.',
    'Marque une pause, puis étends tes bras vers le haut pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0407 dumbbell side bend
  ex_side_bend_dumbbell: [
    'Tiens-toi bien droit, les pieds écartés à la largeur des épaules, et tiens un haltère dans une main, en le laissant pendre le long de ton côté.',
    'En gardant le dos droit et ta sangle abdominale gainée, penche-toi lentement sur le côté au niveau de la taille vers le côté opposé de l\'haltère, en abaissant le poids aussi loin que tu peux confortablement.',
    'Marque une pause, puis reviens lentement à la position de départ.',
    'Répète le nombre de répétitions souhaité, puis change de côté et recommence.',
  ],
  // 2133 farmers walk
  ex_farmers_walk_dumbbell: [
    'Tiens-toi bien droit avec un haltère dans chaque main, les paumes tournées vers tes côtés.',
    'Garde le dos droit et tes épaules en arrière.',
    'Fais de petits pas contrôlés vers l\'avant, en gardant une posture bien droite.',
    'Continue à marcher sur la distance ou le temps souhaité.',
    'Pour terminer, arrête de marcher et abaisse prudemment les haltères le long de tes flancs.',
  ],
  // 0743 sled hack squat
  ex_hack_squat_machine: [
    'Règle la machine à traîneau dans une position confortable pour ta taille.',
    'Tiens-toi debout, les pieds écartés à la largeur des épaules sur la plateforme, les orteils légèrement tournés vers l\'extérieur.',
    'Tiens-toi aux poignées ou aux barres pour la stabilité.',
    'Abaisse ton corps en fléchissant tes genoux et tes hanches, en gardant ton dos droit et ta poitrine relevée.',
    'Continue à descendre jusqu\'à ce que tes cuisses soient parallèles au sol ou légèrement en dessous.',
    'Marque une pause, puis pousse sur tes talons pour ramener ton corps vers le haut jusqu\'à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0605 lever standing calf raise
  ex_standing_calf_raise_machine: [
    'Règle la machine à ta hauteur et tiens-toi debout, les pieds écartés à la largeur des épaules.',
    'Place tes épaules sous les coussins et tiens les poignées pour plus de stabilité.',
    'Lève tes talons aussi haut que possible en étendant tes chevilles.',
    'Marque une pause en haut, puis abaisse lentement tes talons pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0594 lever seated calf raise
  ex_seated_calf_raise_machine: [
    'Règle la hauteur du siège de sorte que tes genoux soient légèrement fléchis et que tes pieds soient à plat sur le repose-pieds.',
    'Place tes orteils sur le repose-pieds, les talons dans le vide.',
    'Saisis les poignées ou les côtés du siège pour te stabiliser.',
    'Pousse sur la plante de tes pieds pour lever tes talons aussi haut que possible.',
    'Marque une pause en haut, puis abaisse lentement tes talons pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 1391 sled calf press on leg press
  ex_calf_press_on_leg_press: [
    'Règle le siège de la presse à jambes de sorte que tes genoux soient légèrement fléchis lorsque tes pieds sont sur le traîneau.',
    'Place tes pieds écartés à la largeur des épaules sur le traîneau, les orteils pointés vers l\'avant.',
    'Relâche les poignées de sécurité et pousse la machine à traîneau loin de toi en étendant tes genoux et tes chevilles.',
    'Marque une pause en haut du mouvement, puis abaisse lentement le traîneau en fléchissant tes genoux et tes chevilles.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0598 lever seated hip adduction
  ex_hip_adductor_machine: [
    'Règle la hauteur du siège et installe-toi sur la machine, le dos contre le dossier.',
    'Place tes pieds sur les repose-pieds et saisis les poignées pour la stabilité.',
    'Sollicite tes muscles adducteurs et rapproche lentement tes jambes, en contractant l\'intérieur de tes cuisses.',
    'Marque une pause au sommet de la contraction, puis reviens lentement à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0573 lever back extension
  ex_back_extension_machine: [
    'Règle la machine pour l\'adapter à ta taille et à ton amplitude de mouvement.',
    'Assieds-toi sur la machine, le dos contre le coussinet et les pieds bien calés.',
    'Place tes mains sur les poignées ou les barres de prise.',
    'Gaine ta sangle abdominale et penche-toi lentement en avant, en laissant ton dos s\'arrondir légèrement.',
    'Marque une pause en position basse, en ressentant un étirement dans le bas de ton dos.',
    'En utilisant les muscles de ton dos, relève lentement ton torse vers la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 1299 lever incline chest press
  ex_incline_chest_press_machine: [
    'Règle le siège et le dossier de la machine à levier dans une position confortable.',
    'Assieds-toi sur la machine, le dos contre le dossier et les pieds à plat sur le sol.',
    'Saisis les poignées avec une prise en pronation et place tes mains légèrement plus écartées que la largeur des épaules.',
    'Pousse les poignées vers l\'avant et loin de ton corps jusqu\'à ce que tes bras soient complètement tendus.',
    'Marque une pause, puis plie lentement tes coudes et ramène les poignées vers ta poitrine.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0584 lever lateral raise
  ex_lateral_raise_machine: [
    'Règle la hauteur du siège et installe-toi sur la machine, le dos contre le coussin.',
    'Saisis les poignées avec une prise en pronation et garde les bras tendus.',
    'Expire et lève tes bras sur les côtés jusqu\'à ce qu\'ils soient parallèles au sol.',
    'Marque une pause en haut, puis inspire et abaisse lentement tes bras pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0602 lever seated reverse fly
  ex_reverse_fly_machine: [
    'Règle la hauteur du siège et installe-toi sur la machine, la poitrine contre le coussin et les pieds à plat sur le sol.',
    'Saisis les poignées avec une prise en pronation et garde les bras légèrement fléchis.',
    'Expire et resserre tes omoplates en tirant les poignées vers l\'arrière et vers l\'extérieur, loin de ton corps.',
    'Marque une pause au sommet de la contraction, puis inspire et reviens lentement à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0604 lever shrug
  ex_shrug_machine: [
    'Règle la hauteur du siège et installe-toi sur la machine à levier, le dos contre le coussin.',
    'Saisis les poignées avec une prise en pronation et garde les bras tendus.',
    'En gardant le dos droit, lève tes épaules vers tes oreilles le plus haut possible.',
    'Maintiens la contraction un moment, puis abaisse lentement tes épaules jusqu\'à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0575 lever bicep curl
  ex_bicep_curl_machine: [
    'Règle la hauteur du siège et installe-toi sur la machine, le dos contre le coussin.',
    'Saisis les poignées avec une prise en supination, les paumes tournées vers le haut, et garde les coudes près de tes flancs.',
    'Expire et remonte les poignées vers le haut, en contractant tes biceps.',
    'Marque une pause en haut du mouvement, en contractant tes biceps.',
    'Inspire et abaisse lentement les poignées jusqu\'à la position de départ, en tendant complètement les bras.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0592 lever preacher curl
  ex_preacher_curl_machine: [
    'Règle la hauteur du siège et installe-toi sur la machine à levier.',
    'Place le haut de tes bras sur le coussin et saisis les poignées en prise supination.',
    'Garde le dos droit et tes coudes positionnés sur le coussin.',
    'Expire et remonte tes avant-bras vers le haut de tes bras, en contractant tes biceps.',
    'Marque une pause en haut du mouvement, en contractant tes biceps.',
    'Inspire et abaisse lentement les poignées jusqu\'à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0607 lever triceps extension
  ex_triceps_extension_machine: [
    'Règle la hauteur du siège et installe-toi sur la machine, le dos contre le coussin.',
    'Saisis les poignées avec une prise en pronation et étends complètement les bras devant toi.',
    'En gardant le haut des bras immobile, abaisse lentement les poignées vers ton front en fléchissant tes coudes.',
    'Marque une pause en bas, puis pousse les poignées vers le haut jusqu\'à la position de départ en tendant tes bras.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 1452 lever seated crunch
  ex_crunch_machine: [
    'Assieds-toi sur la machine à levier, le dos contre le coussinet et les pieds à plat sur le sol.',
    'Saisis les poignées ou place tes mains sur les coussins latéraux pour te soutenir.',
    'Gaine tes abdominaux et penche-toi lentement en arrière, en laissant le coussin bouger avec toi.',
    'Une fois le haut de ton corps à un angle de 45 degrés, contracte tes abdominaux et enroule-toi vers l\'avant, en amenant ta poitrine vers tes genoux.',
    'Marque une pause en haut, puis relâche lentement et reviens à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0770 smith squat
  ex_squat_smith: [
    'Règle la machine Smith avec la barre à une hauteur appropriée pour ton squat.',
    'Tiens-toi debout, les pieds écartés à la largeur des épaules, les orteils légèrement tournés vers l\'extérieur.',
    'Positionne-toi sous la barre, en la faisant reposer sur le haut de tes trapèzes et tes épaules.',
    'Saisis la barre avec une prise large, légèrement plus écartée que la largeur des épaules.',
    'Gaine ta sangle abdominale et sors la barre du rack, en reculant pour dégager le support.',
    'En gardant la poitrine relevée et le dos droit, amorce le squat en fléchissant les hanches et les genoux.',
    'Abaisse ton corps jusqu\'à ce que tes cuisses soient parallèles au sol ou légèrement en dessous.',
    'Marque une pause en bas, puis pousse sur tes talons pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0748 smith bench press
  ex_bench_press_smith: [
    'Règle la hauteur de la barre de la machine Smith à hauteur de la poitrine.',
    'Allonge-toi à plat sur le banc, les pieds fermement ancrés au sol.',
    'Saisis la barre avec une prise en pronation légèrement plus écartée que la largeur des épaules.',
    'Sors la barre du support et abaisse-la vers ta poitrine, en gardant les coudes rentrés.',
    'Marque une pause lorsque la barre touche ta poitrine.',
    'Repousse la barre vers le haut jusqu\'à la position de départ en tendant complètement tes bras.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0757 smith incline bench press
  ex_incline_bench_press_smith: [
    'Règle le banc sur une inclinaison de 30 à 45 degrés.',
    'Assieds-toi sur le banc, le dos bien à plat contre le coussin et les pieds fermement au sol.',
    'Saisis la barre avec une prise en pronation un peu plus large que la largeur des épaules.',
    'Sors la barre du support et abaisse-la lentement vers le haut de ta poitrine, en gardant les coudes légèrement rentrés.',
    'Marque une pause en bas, puis pousse la barre vers le haut jusqu\'à la position de départ, en tendant complètement tes bras.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0766 smith shoulder press
  ex_overhead_press_smith: [
    'Règle la hauteur du siège et installe-toi sur la machine Smith, les pieds écartés à la largeur des épaules.',
    'Saisis la barre avec une prise en pronation, un peu plus large que la largeur des épaules.',
    'Soulève la barre du rack et positionne-la à hauteur des épaules, les coudes fléchis et les paumes tournées vers l\'avant.',
    'Pousse la barre vers le haut jusqu\'à ce que tes bras soient complètement tendus au-dessus de ta tête.',
    'Marque une pause en haut, puis abaisse lentement la barre à hauteur des épaules.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0767 smith shrug
  ex_shrug_smith: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules et les genoux légèrement fléchis.',
    'Saisis la barre avec une prise en pronation, les mains un peu plus larges que la largeur des épaules.',
    'Garde tes bras tendus et tes épaules relâchées.',
    'Monte tes épaules vers tes oreilles, en contractant tes trapèzes en haut.',
    'Maintiens un moment, puis abaisse lentement tes épaules jusqu\'à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0773 smith standing leg calf raise
  ex_standing_calf_raise_smith: [
    'Règle la barre de la machine Smith à une hauteur qui te permet de te tenir debout, les pieds à plat sur le sol et les épaules sous la barre.',
    'Positionne-toi sous la barre, les pieds écartés à la largeur des épaules et les orteils pointés vers l\'avant.',
    'Place tes mains sur la barre pour la stabilité.',
    'Sollicite tes mollets et lève lentement tes talons du sol, en soulevant ton corps sur la pointe des pieds.',
    'Marque une pause en haut, puis abaisse lentement tes talons pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0175 cable kneeling crunch
  ex_cable_crunch: [
    'Fixe une poignée à corde à une poulie haute et agenouille-toi dos à la machine.',
    'Tiens la poignée corde des deux mains et place-la derrière ta tête, en gardant tes coudes vers les côtés.',
    'En gardant tes hanches immobiles, fléchis ta taille et enroule ton torse vers tes cuisses.',
    'Marque une pause en bas, puis reviens lentement à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0196 cable pull through (with rope)
  ex_cable_pull_through: [
    'Tiens-toi dos à la machine à câble, les pieds écartés à la largeur des épaules.',
    'Saisis la corde avec les deux mains et avance d\'un pas, en créant de la tension dans le câble.',
    'Fléchis les hanches et abaisse le haut de ton corps jusqu\'à ce qu\'il soit parallèle au sol, en gardant ton dos droit.',
    'Contracte tes fessiers et tes ischio-jambiers pour ramener ton corps vers le haut en position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0243 cable twist
  ex_cable_twist: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules, face à la machine à câble.',
    'Tiens la poignée de câble des deux mains devant ta poitrine, en gardant tes bras légèrement fléchis.',
    'Gaine ta sangle abdominale et tourne ton torse vers la droite, en tirant le câble en travers de ton corps.',
    'Marque une pause à la fin du mouvement, en ressentant la contraction dans tes abdominaux et tes obliques.',
    'Reviens lentement à la position de départ, en résistant à la traction du câble.',
    'Répète le mouvement vers le côté gauche.',
    'Continue à alterner les côtés pour le nombre de répétitions souhaité.',
  ],
  // 0245 cable underhand pulldown
  ex_lat_pulldown_underhand_cable: [
    'Règle la machine à câble de sorte que la barre de tirage soit à une hauteur au-dessus de ta tête.',
    'Assieds-toi sur le siège et saisis la barre de tirage avec une prise en supination, les mains un peu plus écartées que la largeur des épaules.',
    'Garde le dos droit et penche-toi légèrement vers l\'arrière.',
    'Tire la barre vers ta poitrine, en contractant tes omoplates.',
    'Marque une pause en bas du mouvement, puis relâche lentement la barre jusqu\'à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0218 cable seated wide-grip row
  ex_seated_wide_grip_row_cable: [
    'Assieds-toi sur la machine de tirage horizontal, les pieds à plat sur les repose-pieds et les genoux légèrement fléchis.',
    'Saisis la poignée avec une prise large en pronation, les paumes tournées vers le bas.',
    'Garde le dos droit et penche-toi légèrement vers l\'avant à partir des hanches.',
    'Tire la poignée vers le bas de ta poitrine en contractant tes omoplates l\'une vers l\'autre.',
    'Marque une pause au sommet de la contraction.',
    'Relâche lentement la poignée pour revenir à la position de départ, en étendant complètement les bras.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0238 cable straight arm pulldown
  ex_straight_arm_pulldown_cable: [
    'Fixe une barre droite à la poulie haute d\'une machine à câble.',
    'Tiens-toi face à la machine, les pieds écartés à la largeur des épaules.',
    'Saisis la barre avec une prise en pronation, en gardant tes bras tendus et tes paumes tournées vers le bas.',
    'Contracte tes grands dorsaux et tire la barre vers le bas jusqu\'à tes cuisses, en gardant les bras tendus pendant tout le mouvement.',
    'Marque une pause en bas, puis ramène lentement la barre à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0178 cable lateral raise
  ex_lateral_raise_cable: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules et saisis les poignées du câble en prise pronation.',
    'Garde tes bras tendus et ta sangle abdominale gainée.',
    'Lève tes bras sur les côtés jusqu\'à ce qu\'ils soient parallèles au sol.',
    'Marque une pause en haut, puis abaisse lentement tes bras pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0162 cable front raise
  ex_front_raise_cable: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules et saisis la poignée du câble en prise pronation.',
    'Garde le dos droit et ta sangle abdominale gainée.',
    'Lève la poignée du câble devant toi en gardant tes bras tendus et tes paumes tournées vers le bas.',
    'Continue à soulever jusqu\'à ce que tes bras soient parallèles au sol.',
    'Marque une pause en haut, puis abaisse lentement la poignée du câble pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0154 cable cross-over revers fly
  ex_reverse_fly_cable: [
    'Fixe une poignée en D à chaque poulie basse du câble et tiens-toi au milieu de la machine à câbles croisés.',
    'Saisis les poignées avec une prise pronation (paumes tournées vers le bas) et fais un pas en avant, en plaçant tes pieds écartés à la largeur des épaules.',
    'Fléchis légèrement les genoux et penche-toi vers l\'avant au niveau de la taille en gardant le dos droit et tes abdominaux gainés.',
    'Les bras tendus sur les côtés et légèrement fléchis aux coudes, expire et contracte tes omoplates en tirant les câbles vers l\'arrière et vers le haut dans un mouvement d\'oiseau inversé.',
    'Marque une pause au sommet de la contraction, puis inspire et reviens lentement à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0246 cable upright row
  ex_upright_row_cable: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules, les genoux légèrement fléchis, et tiens l\'accessoire du câble en prise pronation.',
    'Garde le dos droit et ta sangle abdominale gainée tout au long de l\'exercice.',
    'Tire l\'accessoire du câble droit vers le haut en direction de ton menton, en menant avec tes coudes.',
    'Marque une pause en haut, en rapprochant tes omoplates l\'une de l\'autre.',
    'Abaisse lentement la poignée du câble vers la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0165 cable hammer curl (with rope)
  ex_hammer_curl_cable: [
    'Tiens-toi debout bien droit, les pieds écartés à la largeur des épaules et les genoux légèrement fléchis.',
    'Tiens l\'accessoire corde du câble en prise supination, les paumes tournées l\'une vers l\'autre et les bras complètement étendus.',
    'En gardant le haut des bras immobile, expire et fléchis les poids en contractant tes biceps.',
    'Continue à lever la corde attachée au câble jusqu\'à ce que tes biceps soient complètement contractés et que la corde soit à hauteur d\'épaule.',
    'Maintiens la position contractée pendant une brève pause en contractant tes biceps.',
    'Inspire et commence lentement à abaisser la corde du câble jusqu\'à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0194 cable overhead triceps extension (rope attachment)
  ex_triceps_extension_cable: [
    'Fixe une corde à une machine à câble en position haute.',
    'Tiens-toi dos à la machine, les pieds écartés à la largeur des épaules.',
    'Saisis la corde des deux mains, les paumes tournées l\'une vers l\'autre, et amène tes mains au-dessus de ta tête.',
    'Garde le haut des bras près de la tête et les coudes pointés vers l\'avant.',
    'Abaisse lentement la corde derrière ta tête en fléchissant les coudes.',
    'Marque une pause, puis étends tes bras vers le haut pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0222 cable side bend
  ex_side_bend_cable: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules et saisis la poignée du câble d\'une main.',
    'Garde le dos droit et ta sangle abdominale gainée.',
    'Penche-toi lentement sur le côté au niveau de la taille, en abaissant la poignée du câble vers ton genou.',
    'Marque une pause, puis reviens à la position de départ.',
    'Répète de l\'autre côté.',
    'Alterne les côtés pour le nombre de répétitions souhaité.',
  ],
  // 0549 kettlebell swing
  ex_kettlebell_swing: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules, les orteils légèrement tournés vers l\'extérieur.',
    'Tiens le kettlebell des deux mains devant ton corps, les bras étendus.',
    'Fléchis légèrement les genoux et bascule au niveau des hanches en poussant tes fesses vers l\'arrière.',
    'Balance le kettlebell vers l\'arrière entre tes jambes, en gardant les bras tendus et le dos plat.',
    'Pousse tes hanches vers l\'avant et balance le kettlebell jusqu\'à hauteur d\'épaule, en utilisant l\'élan généré par tes hanches.',
    'Laisse le kettlebell revenir en balancier entre tes jambes et répète le mouvement pour le nombre de répétitions souhaité.',
  ],
  // 0551 kettlebell turkish get up (squat style)
  ex_kettlebell_turkish_get_up: [
    'Commence allongé sur le dos, les jambes tendues et le kettlebell tenu dans ta main droite, le bras complètement tendu au-dessus de ton épaule.',
    'Fléchis ton genou droit et pose ton pied droit à plat sur le sol en gardant ta jambe gauche tendue.',
    'En poussant sur ton pied droit, soulève tes hanches du sol, en venant dans une position de pont.',
    'Fais glisser ta jambe gauche sous ton corps, en fléchissant le genou gauche et en posant le pied gauche à plat sur le sol.',
    'Fais pivoter ton torse vers la gauche, en amenant ta main gauche au sol pour te soutenir.',
    'En poussant sur ton pied droit et ta main gauche, soulève ton torse du sol, en venant dans une position agenouillée.',
    'Depuis la position à genoux, lève-toi en gardant le kettlebell tendu au-dessus de la tête.',
    'Inverse le mouvement pour revenir à la position de départ.',
    'Répète l\'exercice de l\'autre côté, en commençant avec le kettlebell dans ta main gauche.',
  ],
  // 0534 kettlebell goblet squat
  ex_goblet_squat_kettlebell: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules, en tenant un kettlebell près de ta poitrine à deux mains.',
    'En gardant la poitrine relevée et la sangle abdominale gainée, abaisse ton corps en position de squat en fléchissant les genoux et les hanches.',
    'Continue à descendre jusqu\'à ce que tes cuisses soient parallèles au sol, ou aussi bas que tu peux confortablement aller.',
    'Marque une pause en bas, puis pousse sur tes talons pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0550 kettlebell thruster
  ex_thruster_kettlebell: [
    'Commence debout, les pieds écartés à la largeur des épaules, en tenant un kettlebell devant ta poitrine à deux mains, les paumes tournées l\'une vers l\'autre.',
    'Descends en position de squat en fléchissant tes genoux et en poussant tes hanches vers l\'arrière, en gardant ta poitrine relevée et ton dos droit.',
    'Une fois au bas du squat, pousse explosivement sur tes talons pour te relever tout en poussant simultanément le kettlebell au-dessus de ta tête.',
    'Verrouille tes bras en haut du mouvement, en étendant complètement tes coudes.',
    'Abaisse le kettlebell jusqu\'à la position de départ en inversant le mouvement, en fléchissant tes coudes et en ramenant le poids à ta poitrine.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 3124 resistance band seated chest press
  ex_chest_press_band: [
    'Assieds-toi sur une chaise ou un banc, le dos droit et les pieds à plat sur le sol.',
    'Tiens les poignées de l\'élastique dans chaque main, les paumes tournées vers le bas et les coudes fléchis à un angle de 90 degrés.',
    'Étends tes bras vers l\'avant, en poussant l\'élastique loin de ta poitrine.',
    'Marque une pause à la fin du mouvement, puis reviens lentement à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0978 band front raise
  ex_front_raise_band: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules et tiens l\'élastique devant tes cuisses, paumes tournées vers le bas.',
    'Garde tes bras tendus et lève-les lentement vers l\'avant jusqu\'à ce qu\'ils soient parallèles au sol.',
    'Marque une pause en haut, puis abaisse lentement tes bras pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 1004 band squat
  ex_squat_band: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules, l\'élastique placé juste au-dessus de tes genoux.',
    'En gardant la poitrine relevée et la sangle abdominale gainée, pousse tes hanches vers l\'arrière et fléchis tes genoux pour descendre en position de squat.',
    'Assure-toi que tes genoux sont alignés au-dessus de tes orteils et que ton poids repose sur tes talons.',
    'Marque une pause en bas, puis pousse sur tes talons pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 1354 medicine ball overhead slam
  ex_ball_slams: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules, en tenant un médecine-ball à deux mains au-dessus de ta tête.',
    'Gaine ta sangle abdominale et garde ton dos droit.',
    'Fléchis légèrement les genoux et projette avec force le médecine-ball au sol devant toi.',
    'En claquant le ballon vers le sol, utilise tout ton corps pour générer de la puissance, y compris tes épaules et ta sangle abdominale.',
    'Attrape la balle au rebond et répète le nombre de répétitions souhaité.',
  ],
  // 0652 pull-up
  ex_pullup: [
    'Suspends-toi à une barre de traction, les paumes tournées vers l\'extérieur et les bras complètement étendus.',
    'Gaine ta sangle abdominale et resserre tes omoplates.',
    'Tire ton corps vers le haut en direction de la barre en fléchissant tes coudes et en amenant ta poitrine vers la barre.',
    'Marque une pause en haut du mouvement, puis abaisse lentement ton corps jusqu\'à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 1326 chin-up
  ex_chinup: [
    'Suspends-toi à une barre de traction, les paumes tournées vers toi et les mains écartées à la largeur des épaules.',
    'Gaine ta sangle abdominale et tire ton corps vers la barre, en menant avec ta poitrine.',
    'Continue à tirer jusqu\'à ce que ton menton soit au-dessus de la barre.',
    'Marque une pause en haut, puis abaisse lentement ton corps pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0017 assisted pull-up
  ex_pullup_assisted: [
    'Règle la machine aux réglages de poids et de hauteur souhaités.',
    'Saisis les poignées avec une prise en pronation, légèrement plus écartées que la largeur des épaules.',
    'Suspends-toi, les bras complètement étendus et les pieds décollés du sol.',
    'Sollicite les muscles de ton dos et tire ton corps vers les poignées, en gardant tes coudes près de ton corps.',
    'Continue à tirer jusqu\'à ce que ton menton soit au-dessus des poignées.',
    'Marque une pause en haut, puis abaisse lentement ton corps pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0572 lever assisted chin-up
  ex_chinup_assisted: [
    'Règle la machine à levier au niveau de résistance souhaité.',
    'Tiens-toi sur la plateforme pour les pieds et saisis les poignées en prise pronation, légèrement plus écartées que la largeur des épaules.',
    'Suspends-toi, les bras complètement étendus, en gardant le corps droit.',
    'Sollicite les muscles de ton dos et tire ton corps vers les poignées, en menant avec ta poitrine.',
    'Continue à tirer jusqu\'à ce que ton menton soit au-dessus des poignées.',
    'Marque une pause en haut, puis abaisse lentement ton corps pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0019 assisted triceps dip (kneeling)
  ex_dips_assisted: [
    'Règle la machine au poids et à la hauteur souhaités.',
    'Mets-toi à genoux sur le coussinet face à la machine, les mains agrippant les poignées.',
    'Abaisse ton corps en fléchissant tes coudes, en gardant ton dos droit et près de la machine.',
    'Marque une pause en bas, puis pousse-toi vers le haut jusqu\'à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0251 chest dip
  ex_chest_dip: [
    'Positionne-toi sur des barres parallèles, les bras complètement tendus et le corps droit.',
    'Abaisse ton corps en fléchissant tes coudes jusqu\'à ce que tes épaules soient sous tes coudes.',
    'Repousse-toi vers le haut jusqu\'à la position de départ en tendant tes bras.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0631 muscle up
  ex_muscle_up: [
    'Commence suspendu à une barre de traction, les paumes tournées vers l\'extérieur et les bras complètement tendus.',
    'Gaine ta sangle abdominale et tire ton corps vers la barre, en menant avec ta poitrine.',
    'Une fois en haut du mouvement, change ta prise pour que tes paumes soient tournées vers toi.',
    'Continue à te hisser jusqu\'à ce que ta poitrine soit au-dessus de la barre et que tes bras soient complètement fléchis.',
    'Inverse le mouvement en t\'abaissant lentement à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0499 inverted row
  ex_inverted_row_bodyweight: [
    'Installe une barre à hauteur de taille ou utilise un entraîneur en suspension.',
    'Tiens-toi face à la barre ou au sangle de suspension, les pieds écartés à la largeur des épaules.',
    'Saisis la barre ou les poignées avec une prise en pronation, un peu plus large que la largeur des épaules.',
    'Penche-toi en arrière, en gardant le corps droit et les talons au sol.',
    'Tire ta poitrine vers la barre ou les poignées en contractant tes omoplates l\'une vers l\'autre.',
    'Marque une pause en haut, puis abaisse-toi lentement pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0471 handstand push-up
  ex_handstand_push_up: [
    'Trouve un mur et tourne-lui le dos, en te tenant à quelques pas.',
    'Place tes mains au sol écartées à la largeur des épaules et lance tes pieds contre le mur, pour arriver en position d\'équilibre sur les mains.',
    'Plie tes coudes et abaisse ta tête vers le sol en gardant ton corps aligné.',
    'Pousse à travers tes mains et étends tes bras pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 3211 kneeling push-up (male)
  ex_pushup_knees: [
    'Commence à genoux au sol, les mains écartées à la largeur des épaules, les doigts pointés vers l\'avant.',
    'Étends tes jambes derrière toi, en appui sur la pointe des pieds, de sorte que ton corps forme une ligne droite de la tête aux talons.',
    'Gaine ta sangle abdominale et abaisse ton corps vers le sol en pliant tes coudes, en les gardant près de tes flancs.',
    'Continue à descendre jusqu\'à ce que ta poitrine soit juste au-dessus du sol, puis repousse vers le haut jusqu\'à la position de départ en tendant tes bras.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0283 diamond push-up
  ex_pushup_diamond: [
    'Commence en position de planche haute, les mains rapprochées, formant un losange avec tes pouces et tes index.',
    'Garde ton corps bien aligné de la tête aux pieds, en gainant ta sangle abdominale et tes fessiers.',
    'Abaisse ta poitrine vers le losange formé par tes mains, en gardant les coudes près de ton corps.',
    'Marque une pause en bas, puis pousse-toi vers le haut jusqu\'à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 1759 single leg squat (pistol) male
  ex_pistol_squat: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules et les bras tendus devant toi.',
    'Décolle ton pied droit du sol et étends-le vers l\'avant.',
    'Abaisse lentement ton corps en fléchissant ton genou gauche et en poussant tes hanches vers l\'arrière.',
    'Garde la poitrine relevée et le dos droit pendant que tu descends.',
    'Descends jusqu\'à ce que ta cuisse gauche soit parallèle au sol, ou aussi bas que tu peux confortablement aller.',
    'Marque une pause en bas, puis pousse sur ton talon gauche pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité, puis change de jambe.',
  ],
  // 0514 jump squat
  ex_jump_squat: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules.',
    'Abaisse ton corps en position de squat en fléchissant tes genoux et en poussant tes hanches vers l\'arrière.',
    'Saute du sol de manière explosive, en étendant tes hanches, tes genoux et tes chevilles.',
    'En plein saut, ramène rapidement tes bras vers l\'avant pour l\'équilibre.',
    'Atterris en douceur sur la pointe des pieds et enchaîne immédiatement avec la répétition suivante.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 3193 glute-ham raise
  ex_glute_ham_raise: [
    'Règle la machine à glute-ham raise pour l\'adapter à ton corps.',
    'Positionne-toi face contre terre sur la machine, les chevilles bien fixées.',
    'Place tes mains sur ta poitrine ou croise-les sur ta poitrine.',
    'Contracte tes ischio-jambiers et tes fessiers pour lever le haut du corps vers le plafond.',
    'Continue à soulever jusqu\'à ce que ton corps forme une ligne droite de ta tête à tes talons.',
    'Marque une pause en haut, puis abaisse lentement ton corps pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0489 hyperextension
  ex_back_extension: [
    'Règle le banc à lombaires de sorte que le haut de tes cuisses repose sur le coussin et que tes pieds soient bien fixés.',
    'Croise tes bras sur ta poitrine ou place tes mains derrière ta tête.',
    'Abaisse le haut de ton corps vers le sol tout en gardant le dos droit.',
    'Marque une pause en bas, puis relève le haut de ton corps jusqu\'à ce qu\'il soit aligné avec tes jambes.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 3013 low glute bridge on floor
  ex_glute_bridge: [
    'Allonge-toi sur le dos, les genoux fléchis et les pieds à plat au sol.',
    'Place tes bras le long de ton corps, les paumes tournées vers le bas.',
    'Contracte tes fessiers et ta sangle abdominale, puis soulève tes hanches du sol jusqu\'à ce que ton corps forme une ligne droite de tes genoux à tes épaules.',
    'Marque une pause en haut, en contractant tes fessiers.',
    'Abaisse lentement tes hanches vers la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 3645 single leg bridge with outstretched leg
  ex_single_leg_bridge: [
    'Allonge-toi sur le dos, les genoux fléchis et les pieds à plat au sol.',
    'Étends une jambe droit devant toi.',
    'Contracte tes fessiers et soulève tes hanches du sol, en formant une ligne droite de tes genoux à tes épaules.',
    'Maintiens un moment en haut, puis abaisse lentement tes hanches jusqu\'à la position de départ.',
    'Répète le nombre de répétitions souhaité, puis change de jambe.',
  ],
  // 1373 bodyweight standing calf raise
  ex_standing_calf_raise_bodyweight: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules, les orteils pointés vers l\'avant.',
    'Place tes mains sur un mur ou une surface stable pour l\'équilibre.',
    'Lève lentement les talons du sol, en reportant le poids de ton corps sur la pointe des pieds.',
    'Marque une pause en haut, puis abaisse lentement tes talons pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0735 sit-up v. 2
  ex_sit_up: [
    'Allonge-toi sur le dos, les genoux fléchis et les pieds à plat au sol.',
    'Place tes mains derrière ta tête avec tes coudes pointés vers l\'extérieur.',
    'En gainant tes abdominaux, soulève lentement le haut de ton corps du sol, en t\'enroulant vers l\'avant jusqu\'à ce que ton torse forme un angle de 45 degrés.',
    'Marque une pause en haut, puis abaisse lentement le haut de ton corps pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0277 decline crunch
  ex_decline_crunch: [
    'Allonge-toi sur un banc décliné, les pieds bloqués et les genoux fléchis à un angle de 90 degrés.',
    'Place tes mains derrière ta tête ou croisées sur ta poitrine.',
    'Gaine tes abdominaux et lève ton haut du corps vers tes genoux, en enroulant ton torse.',
    'Marque une pause en haut, puis abaisse lentement le haut de ton corps pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0872 reverse crunch
  ex_reverse_crunch: [
    'Allonge-toi sur le dos, les bras tendus le long du corps.',
    'Fléchis les genoux et décolle les pieds du sol en amenant tes cuisses perpendiculaires au sol.',
    'Contracte tes abdominaux et enroule tes hanches en les décollant du sol, en ramenant tes genoux vers ta poitrine.',
    'Marque une pause en haut, puis abaisse lentement tes hanches pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 1495 oblique crunch v. 2
  ex_oblique_crunch: [
    'Allonge-toi sur le dos, les genoux fléchis et les pieds à plat au sol.',
    'Place tes mains derrière ta tête ou croise-les sur ta poitrine.',
    'Gaine tes abdominaux et décolle tes omoplates du sol, en faisant pivoter ton torse d\'un côté.',
    'Marque une pause, puis abaisse tes omoplates jusqu\'à la position de départ.',
    'Répète de l\'autre côté.',
    'Continue à alterner les côtés pour le nombre de répétitions souhaité.',
  ],
  // 0687 russian twist
  ex_russian_twist: [
    'Assieds-toi au sol, les genoux fléchis et les pieds à plat sur le sol.',
    'Penche-toi légèrement en arrière en gardant le dos droit et la sangle abdominale gainée.',
    'Joins tes mains devant ta poitrine ou tiens un poids si tu le souhaites.',
    'Décolle tes pieds du sol, en équilibre sur tes ischions.',
    'Fais pivoter ton torse vers la droite, en amenant tes mains ou le poids vers le côté droit de ton corps.',
    'Marque une pause, puis fais pivoter ton torse vers la gauche, en amenant tes mains ou le poids vers le côté gauche de ton corps.',
    'Continue à alterner les côtés pour le nombre de répétitions souhaité.',
  ],
  // 0472 hanging leg raise
  ex_hanging_leg_raise: [
    'Suspends-toi à une barre de traction, les bras complètement étendus et les paumes tournées vers l\'extérieur.',
    'Gaine ta sangle abdominale et lève tes jambes devant toi, en les gardant droites.',
    'Continue à soulever jusqu\'à ce que tes jambes soient parallèles au sol ou aussi haut que tu peux confortablement aller.',
    'Marque une pause en haut, puis abaisse lentement tes jambes pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0011 assisted hanging knee raise
  ex_hanging_knee_raise: [
    'Suspends-toi à une barre de traction, les bras complètement étendus et les paumes tournées vers l\'extérieur.',
    'Gaine tes muscles abdominaux et amène tes genoux vers ta poitrine, en fléchissant les hanches et les genoux.',
    'Marque une pause en haut du mouvement, en contractant tes abdominaux.',
    'Abaisse lentement tes jambes vers la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 3224 jack jump (male)
  ex_jumping_jack: [
    'Tiens-toi debout, les pieds joints et les bras le long du corps.',
    'Saute en écartant les pieds et en levant les bras au-dessus de ta tête.',
    'À l\'atterrissage, saute rapidement pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 2311 walking on stepmill
  ex_stair_climber_cardio: [
    'Règle le stepmill à un niveau confortable.',
    'Monte sur la machine et pose les mains sur les rampes pour te soutenir.',
    'Commence à marcher en posant un pied sur une marche puis l\'autre, en alternant les jambes.',
    'Maintiens une posture bien droite et gaine tes muscles abdominaux.',
    'Continue à marcher pendant la durée ou la distance souhaitée.',
    'Augmente progressivement l\'intensité ou la vitesse à mesure que tu te sens plus à l\'aise avec l\'exercice.',
    'Pense à récupérer et à t\'étirer après avoir terminé l\'exercice.',
  ],
  // 2142 ski ergometer
  ex_ski_erg_cardio: [
    'Règle la hauteur du siège et les repose-pieds dans une position confortable.',
    'Saisis les poignées avec une prise en pronation, les paumes tournées vers le bas.',
    'Redresse-toi bien droit, les pieds à plat sur les repose-pieds.',
    'Étends les bras droit devant toi, en gardant les coudes légèrement fléchis.',
    'Contracte tes triceps et pousse les poignées vers le bas jusqu\'à tes cuisses.',
    'Marque une pause en bas, puis reviens lentement à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 3419 l-sit on floor
  ex_l_sit_duration: [
    'Assieds-toi au sol, les jambes tendues devant toi.',
    'Place tes mains au sol à côté de tes hanches, les doigts pointés vers l\'avant.',
    'Gaine ta sangle abdominale et lève tes jambes du sol, en les gardant droites.',
    'Essaie d\'amener tes jambes parallèles au sol, en formant un « L » avec ton corps.',
    'Maintiens cette position aussi longtemps que possible.',
    'Abaisse lentement tes jambes vers la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0128 battling ropes
  ex_battle_ropes: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules et les genoux légèrement fléchis.',
    'Tiens une extrémité de la corde dans chaque main, les paumes tournées l\'une vers l\'autre.',
    'Lève tes bras à hauteur des épaules en gardant tes coudes légèrement fléchis.',
    'Commence à faire des vagues alternées avec les cordes en levant et en abaissant rapidement chaque bras.',
    'Continue pendant la durée ou le nombre de répétitions souhaité.',
  ],
  // 1409 barbell glute bridge
  ex_glute_bridge_barbell: [
    'Commence allongé sur le dos sur le sol, les genoux fléchis et les pieds à plat sur le sol.',
    'Place une barre sur tes hanches, en la tenant fermement des deux mains.',
    'Contracte tes fessiers et tes muscles abdominaux, puis soulève tes hanches du sol jusqu\'à ce que ton corps forme une ligne droite de tes genoux à tes épaules.',
    'Marque une pause en haut, en contractant tes fessiers.',
    'Abaisse lentement tes hanches vers la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0078 barbell rear lunge
  ex_reverse_lunge_barbell: [
    'Commence debout, les pieds écartés à la largeur des épaules et une barre posée sur le haut du dos.',
    'Fais un pas en arrière avec le pied droit, en atterrissant sur la pointe du pied.',
    'Fléchis les deux genoux pour abaisser ton corps jusqu\'à ce que ta cuisse gauche soit parallèle au sol.',
    'Pousse à travers ton talon gauche pour revenir à la position de départ.',
    'Répète avec l\'autre jambe.',
  ],
  // 0114 barbell step-up
  ex_step_up_barbell: [
    'Tiens-toi devant un banc ou une marche avec une barre posée sur le haut de ton dos.',
    'Place un pied sur le banc ou la marche, en veillant à ce que tout ton pied soit en contact avec la surface.',
    'Pousse à travers ton talon et monte sur le banc ou la marche en étendant complètement ta hanche et ton genou.',
    'Marque une brève pause en haut, puis redescends jusqu\'à la position de départ.',
    'Répète avec la jambe opposée.',
    'Continue à alterner les jambes pour le nombre de répétitions souhaité.',
  ],
  // 0082 barbell reverse wrist curl
  ex_reverse_wrist_curl_barbell: [
    'Assieds-toi sur un banc, les pieds à plat sur le sol, et tiens une barre avec une prise en pronation, paumes tournées vers le bas.',
    'Pose tes avant-bras sur tes cuisses, en laissant tes poignets dépasser du bord.',
    'Enroule lentement tes poignets vers le haut, en ramenant la barre vers ton corps.',
    'Marque une pause en haut, puis abaisse lentement la barre pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0038 barbell drag curl
  ex_drag_curl_barbell: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules et tiens une barre en prise supination, paumes tournées vers le haut.',
    'Laisse la barre pendre à bout de bras devant tes cuisses.',
    'En gardant le haut des bras immobile, fléchis la barre vers ta poitrine en contractant tes biceps.',
    'Marque une pause en haut, puis abaisse lentement la barre pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0454 ez barbell spider curl
  ex_spider_curl_barbell: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules et tiens la barre EZ en prise supination, paumes tournées vers le haut.',
    'Pose le haut de tes bras sur un banc à prêcher ou un ballon de stabilité, en laissant tes coudes pendre vers le bas.',
    'En gardant le haut des bras immobile, expire et fléchis la barre vers tes épaules.',
    'Marque une pause en haut, en contractant tes biceps.',
    'Inspire et abaisse lentement la barre jusqu\'à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0073 barbell pullover
  ex_pullover_barbell: [
    'Allonge-toi à plat sur un banc, la tête à une extrémité et les pieds au sol.',
    'Tiens une barre avec une prise à la largeur des épaules et étends les bras droit au-dessus de ta poitrine.',
    'En gardant les bras tendus, abaisse la barre derrière ta tête de manière contrôlée jusqu\'à ressentir un étirement dans tes grands dorsaux.',
    'Marque une pause, puis ramène la barre à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0088 barbell seated calf raise
  ex_seated_calf_raise_barbell: [
    'Assieds-toi sur un banc, les pieds à plat sur le sol et une barre posée sur tes cuisses.',
    'Place l\'avant de tes pieds sur une plateforme surélevée, comme un bloc ou une marche.',
    'Positionne la barre en travers de tes cuisses et tiens-la fermement avec tes mains.',
    'En gardant le dos droit et ta sangle abdominale gainée, soulève tes talons du sol en étendant tes chevilles.',
    'Marque une pause en haut, puis abaisse lentement tes talons pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0028 barbell clean and press
  ex_clean_and_press_barbell: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules et la barre au sol devant toi.',
    'Fléchis les genoux et bascule au niveau des hanches pour descendre et saisir la barre en prise pronation, les mains légèrement plus écartées que la largeur des épaules.',
    'Pousse sur tes talons et étends tes hanches et tes genoux pour soulever la barre du sol, en la gardant près de ton corps.',
    'Lorsque la barre atteint tes cuisses, étends tes hanches de façon explosive, hausse les épaules et tire la barre vers ta poitrine.',
    'Lorsque la barre atteint la hauteur de la poitrine, glisse-toi rapidement en dessous et réceptionne-la à hauteur des épaules, les coudes pointés vers l\'avant et les paumes tournées vers le haut.',
    'Depuis la position de réception, développe la barre au-dessus de la tête en tendant tes bras et en poussant la barre droit vers le haut.',
    'Abaisse la barre jusqu\'à la position de départ et répète pour le nombre de répétitions souhaité.',
  ],
  // 0405 dumbbell seated shoulder press
  ex_seated_overhead_press_dumbbell: [
    'Assieds-toi sur un banc avec un haltère dans chaque main, posés sur tes cuisses.',
    'Lève les haltères à hauteur des épaules, paumes tournées vers l\'avant.',
    'Pousse les haltères vers le haut jusqu\'à ce que tes bras soient complètement tendus au-dessus de ta tête.',
    'Marque une pause en haut, puis abaisse lentement les haltères à hauteur des épaules.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 1700 dumbbell push press
  ex_push_press_dumbbell: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules, en tenant un haltère dans chaque main à hauteur d\'épaule.',
    'Fléchis légèrement les genoux et descends ton corps, puis étends tes jambes de façon explosive et pousse les haltères au-dessus de ta tête.',
    'Verrouille tes bras en haut du mouvement, puis abaisse les haltères à hauteur des épaules.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0381 dumbbell rear lunge
  ex_reverse_lunge_dumbbell: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules, en tenant un haltère dans chaque main.',
    'Fais un pas en arrière avec le pied droit, en abaissant ton corps en position de fente.',
    'Fléchis ton genou gauche et abaisse ton corps jusqu\'à ce que ta cuisse gauche soit parallèle au sol.',
    'Marque une pause, puis pousse sur ton talon gauche pour revenir à la position de départ.',
    'Répète de l\'autre côté en reculant ton pied gauche.',
  ],
  // 0431 dumbbell step-up
  ex_step_up_dumbbell: [
    'Tiens-toi devant un banc ou une marche avec un haltère dans chaque main, les paumes tournées vers ton corps.',
    'Place ton pied droit sur le banc ou le step, en veillant à ce que tout ton pied soit en contact avec la surface.',
    'Pousse à travers ton talon droit et soulève ton corps sur le banc ou la marche en tendant ta jambe droite.',
    'Amène ton pied gauche sur le banc ou la marche en te redressant complètement.',
    'Redescends avec le pied gauche, puis avec le pied droit, pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité, puis change de jambe.',
  ],
  // 1757 dumbbell single leg deadlift
  ex_single_leg_deadlift_dumbbell: [
    'Tiens-toi debout, les pieds écartés à la largeur des hanches, en tenant un haltère dans ta main droite.',
    'Reporte ton poids sur ta jambe gauche et soulève légèrement ton pied droit du sol.',
    'En gardant le dos droit, bascule vers l\'avant au niveau des hanches et abaisse l\'haltère vers le sol.',
    'En même temps, étends ta jambe droite tendue derrière toi en gardant une légère flexion dans ton genou gauche.',
    'Abaisse l\'haltère jusqu\'à ce que ton torse et ta jambe droite soient parallèles au sol.',
    'Marque une pause, puis contracte tes fessiers et tes ischio-jambiers pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité, puis change de côté.',
  ],
  // 1379 dumbbell seated calf raise
  ex_seated_calf_raise_dumbbell: [
    'Assieds-toi sur un banc ou une chaise, les pieds à plat sur le sol et un haltère posé sur tes cuisses.',
    'Place l\'avant de tes pieds sur une surface surélevée comme une marche ou un bloc, avec tes talons dans le vide au bord.',
    'Tiens-toi à l\'haltère pour la stabilité.',
    'Lève tes talons aussi haut que possible en reportant le poids de ton corps sur la plante de tes pieds.',
    'Marque une pause en haut, puis abaisse lentement tes talons pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0320 dumbbell incline hammer curl
  ex_incline_hammer_curl_dumbbell: [
    'Assieds-toi sur un banc incliné avec un haltère dans chaque main, paumes tournées vers ton torse et bras entièrement tendus.',
    'Garde ton dos contre le banc et tes pieds à plat sur le sol.',
    'Tout en gardant le haut de tes bras immobile, expire et fléchis les charges en contractant tes biceps.',
    'Continue à lever les poids jusqu\'à ce que tes biceps soient complètement contractés et que les haltères soient à hauteur d\'épaule.',
    'Maintiens la position contractée pendant une brève pause en contractant tes biceps.',
    'Inspire et commence lentement à abaisser les haltères jusqu\'à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0385 dumbbell reverse wrist curl
  ex_reverse_wrist_curl_dumbbell: [
    'Assieds-toi sur un banc ou une chaise, les pieds à plat sur le sol.',
    'Tiens un haltère dans chaque main avec une prise en pronation, les paumes tournées vers le bas.',
    'Pose tes avant-bras sur tes cuisses, en laissant tes poignets dépasser du bord.',
    'Enroule lentement tes poignets vers le haut, en ramenant les haltères vers ton corps.',
    'Marque une pause en haut, puis abaisse lentement les haltères pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 3888 dumbbell one arm snatch
  ex_one_arm_snatch_dumbbell: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules, en tenant un haltère d\'une main en prise pronation.',
    'Fléchis légèrement les genoux et bascule vers l\'avant au niveau des hanches en gardant le dos droit et la poitrine relevée.',
    'Abaisse l\'haltère vers le sol, en le gardant près de ton corps.',
    'Étends de manière explosive tes hanches, tes genoux et tes chevilles, en propulsant l\'haltère vers le haut en ligne droite.',
    'Lorsque l\'haltère atteint la hauteur des épaules, fais rapidement pivoter ta main et propulse-le au-dessus de la tête en étendant complètement ton bras.',
    'Réceptionne l\'haltère au-dessus de ta tête avec une légère flexion des genoux et des hanches.',
    'Abaisse l\'haltère jusqu\'à la position de départ de manière contrôlée.',
    'Répète le nombre de répétitions souhaité, puis passe à l\'autre bras.',
  ],
  // 0151 cable bench press
  ex_bench_press_cable: [
    'Règle la machine à câble à hauteur de la poitrine et attache les poignées.',
    'Tiens-toi dos à la machine, les pieds écartés à la largeur des épaules.',
    'Saisis les poignées avec une prise en pronation et avance pour créer de la tension dans les câbles.',
    'Positionne tes pieds fermement sur le sol et gaine ta sangle abdominale.',
    'Plie tes coudes et amène tes mains à hauteur des épaules en gardant tes coudes à un angle de 90 degrés.',
    'Pousse les poignées vers l\'avant en tendant complètement tes bras devant toi.',
    'Marque une pause, puis inverse lentement le mouvement en ramenant tes mains à la hauteur des épaules.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0219 cable shoulder press
  ex_overhead_press_cable: [
    'Règle la machine à câble de sorte que les poignées soient à hauteur des épaules.',
    'Tiens-toi dos à la machine, les pieds écartés à la largeur des épaules.',
    'Saisis les poignées avec une prise en pronation et amène-les à hauteur des épaules, les coudes fléchis et pointés vers l\'extérieur.',
    'Pousse les poignées vers le haut jusqu\'à ce que tes bras soient complètement tendus au-dessus de ta tête.',
    'Marque une pause en haut, puis abaisse lentement les poignées à hauteur des épaules.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 3563 cable one arm pulldown
  ex_lat_pulldown_single_arm_cable: [
    'Fixe une poignée simple à une machine à câble à poulie haute.',
    'Tiens-toi face à la machine, les pieds écartés à la largeur des épaules.',
    'Saisis la poignée avec une prise en pronation et étends complètement ton bras.',
    'Garde le dos droit et ta sangle abdominale gainée.',
    'Tire la poignée vers le bas le long de ton flanc en gardant ton coude près de ton corps.',
    'Marque une pause en bas du mouvement, en contractant ton grand dorsal.',
    'Relâche lentement la poignée pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
    'Change de côté et répète l\'exercice avec l\'autre bras.',
  ],
  // 0818 twin handle parallel grip lat pulldown
  ex_lat_pulldown_close_grip_cable: [
    'Règle la hauteur du siège et place-toi face à la machine à câble.',
    'Saisis les poignées avec une prise en pronation, les mains écartées à la largeur des épaules.',
    'Assieds-toi et place tes cuisses sous les coussinets, en gardant tes pieds à plat sur le sol.',
    'Penche-toi légèrement en arrière et garde la poitrine ouverte, en maintenant une colonne neutre.',
    'Tire les poignées vers le bas en direction du haut de ta poitrine en contractant tes omoplates l\'une vers l\'autre.',
    'Marque une pause en bas du mouvement, en ressentant la contraction dans tes grands dorsaux.',
    'Relâche lentement les poignées et reviens à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0220 cable shrug
  ex_shrug_cable: [
    'Tiens-toi face à la machine à câble, les pieds écartés à la largeur des épaules.',
    'Saisis les poignées du câble avec une prise en pronation et laisse tes bras pendre devant toi.',
    'En gardant les bras tendus, hausse tes épaules vers tes oreilles.',
    'Maintiens la contraction un moment, puis abaisse lentement tes épaules jusqu\'à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0235 cable standing shoulder external rotation
  ex_external_rotation_cable: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules et les genoux légèrement fléchis.',
    'Tiens la poignée de câble, le bras étendu devant toi, parallèle au sol.',
    'Garde ton coude légèrement fléchi et tes omoplates tirées vers l\'arrière.',
    'Fais pivoter lentement ton bras vers l\'extérieur, en l\'éloignant de ton corps, tout en gardant ton coude dans la même position.',
    'Marque une pause à la fin du mouvement, puis reviens lentement à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 1636 cable overhead curl
  ex_overhead_curl_cable: [
    'Fixe une barre droite à une machine à câble à poulie haute.',
    'Tiens-toi face à la machine, les pieds écartés à la largeur des épaules.',
    'Saisis la barre avec une prise en supination, les mains écartées à la largeur des épaules.',
    'Garde tes coudes près de tes flancs et le haut de tes bras immobile.',
    'Expire et abaisse la barre vers ton front, en gardant le haut de tes bras immobile.',
    'Marque une pause en bas du mouvement, en contractant tes biceps.',
    'Inspire et ramène lentement la barre à la position de départ, en tendant complètement les bras.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0195 cable preacher curl
  ex_preacher_curl_cable: [
    'Règle la machine à câble de sorte que le pupitre à biceps soit à hauteur de la poitrine.',
    'Assieds-toi sur le banc à biceps, place le haut de tes bras sur le coussinet et saisis la poignée du câble en prise supination.',
    'Garde le dos droit et tes coudes rentrés le long de tes flancs.',
    'Enroule lentement la poignée du câble vers tes épaules, en contractant tes biceps en haut du mouvement.',
    'Marque une pause, puis abaisse lentement l\'accessoire du câble jusqu\'à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0581 lever high row
  ex_high_row_machine: [
    'Règle la hauteur du siège et la plateforme pour pieds dans une position confortable.',
    'Assieds-toi sur la machine, la poitrine contre le coussinet et les pieds à plat sur la plateforme de pied.',
    'Saisis les poignées avec une prise en pronation, légèrement plus écartées que la largeur des épaules.',
    'Garde le dos droit et gaine ta sangle abdominale.',
    'Tire les poignées vers ton corps en contractant tes omoplates l\'une vers l\'autre.',
    'Marque une pause au sommet du mouvement, puis relâche lentement les poignées pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0593 lever reverse hyperextension
  ex_reverse_hyperextension_machine: [
    'Règle la machine à levier pour l\'adapter à ton corps et fixe tes pieds dans les cale-pieds.',
    'Allonge-toi face vers le bas sur la machine, le haut du corps pendant hors du bord et les hanches reposant sur le coussinet.',
    'Croise tes bras sur ta poitrine ou place-les derrière ta tête.',
    'Contracte tes fessiers et tes ischio-jambiers pour lever tes jambes vers le haut jusqu\'à ce qu\'elles soient parallèles au sol.',
    'Marque une pause en haut, puis abaisse lentement tes jambes pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 1451 lever seated dip
  ex_seated_dip_machine: [
    'Règle la hauteur du siège de sorte que tes pieds soient à plat sur le sol et que tes genoux forment un angle de 90 degrés.',
    'Saisis les poignées de la machine à levier, les paumes tournées vers le bas et les bras complètement tendus.',
    'Abaisse lentement ton corps en fléchissant les coudes jusqu\'à ce que le haut de tes bras soit parallèle au sol.',
    'Marque une pause, puis repousse-toi vers le haut jusqu\'à la position de départ en tendant tes bras.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0752 smith deadlift
  ex_deadlift_smith: [
    'Règle la machine Smith avec la barre à hauteur de hanche.',
    'Tiens-toi debout, les pieds écartés à la largeur des épaules, les orteils légèrement tournés vers l\'extérieur.',
    'Fléchis les hanches et les genoux en gardant ton dos droit et ta poitrine haute, et saisis la barre en prise pronation légèrement plus large que la largeur des épaules.',
    'Gaine ta sangle abdominale et soulève la barre en étendant tes hanches et tes genoux, en gardant la barre près de ton corps.',
    'Tiens-toi bien droit, en étendant complètement les hanches et les genoux.',
    'Abaisse la barre en fléchissant les hanches et les genoux, en gardant le contrôle et ton dos droit.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0753 smith decline bench press
  ex_decline_bench_press_smith: [
    'Règle le banc décliné à l\'angle souhaité.',
    'Allonge-toi sur le banc, les pieds bloqués sous les cale-pieds.',
    'Saisis la barre avec une prise en pronation un peu plus large que la largeur des épaules.',
    'Sors la barre du support et abaisse-la lentement vers ta poitrine, en gardant les coudes rentrés.',
    'Marque une pause en bas, puis pousse la barre vers le haut jusqu\'à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0751 smith close-grip bench press
  ex_close_grip_bench_press_smith: [
    'Règle la hauteur du siège et installe-toi sur le banc, les pieds à plat sur le sol.',
    'Saisis la barre avec une prise serrée, un peu plus étroite que la largeur des épaules.',
    'Abaisse la barre vers ta poitrine, en gardant tes coudes près de ton corps.',
    'Marque une pause en bas, puis pousse la barre vers le haut jusqu\'à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 1359 smith bent over row
  ex_bent_over_row_smith: [
    'Règle la machine Smith avec la barre à hauteur de hanche.',
    'Tiens-toi face à la barre, les pieds écartés à la largeur des épaules.',
    'Fléchis légèrement les genoux et bascule vers l\'avant au niveau des hanches en gardant le dos droit.',
    'Saisis la barre avec une prise en pronation, les mains un peu plus larges que la largeur des épaules.',
    'Tire la barre vers le bas de ta poitrine, en contractant tes omoplates.',
    'Marque une pause en haut, puis abaisse lentement la barre pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0775 smith upright row
  ex_upright_row_smith: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules, face à la machine Smith.',
    'Saisis la barre avec une prise en pronation, les mains un peu plus larges que la largeur des épaules.',
    'Garde le dos droit et ta sangle abdominale gainée.',
    'Tire la barre vers le haut en direction de ton menton, en menant avec tes coudes.',
    'Marque une pause en haut, puis abaisse lentement la barre pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0533 kettlebell front squat
  ex_front_squat_kettlebell: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules, les orteils légèrement tournés vers l\'extérieur.',
    'Tiens le kettlebell des deux mains devant ta poitrine, près de ton corps.',
    'Gaine ta sangle abdominale et garde ta poitrine relevée pendant que tu abaisses tes hanches vers le bas et l\'arrière, comme si tu t\'asseyais sur une chaise.',
    'Descends jusqu\'à ce que tes cuisses soient parallèles au sol, ou aussi bas que tu peux confortablement aller.',
    'Pousse sur tes talons pour te relever, en contractant tes fessiers en haut.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0552 kettlebell two arm clean
  ex_clean_kettlebell: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules, en tenant un kettlebell devant tes cuisses à deux mains, paumes tournées vers toi.',
    'Fléchis légèrement les genoux et bascule au niveau des hanches en abaissant la kettlebell vers le sol.',
    'Étends de manière explosive tes hanches et tes genoux, en utilisant l\'élan pour tirer la kettlebell vers tes épaules.',
    'Lorsque le kettlebell atteint la hauteur des épaules, fais pivoter tes poignets et réceptionne le kettlebell en position rack, les coudes rentrés et le kettlebell reposant sur l\'arrière de ton avant-bras.',
    'Abaisse le kettlebell jusqu\'à la position de départ et répète pour le nombre de répétitions souhaité.',
  ],
  // 0553 kettlebell two arm military press
  ex_military_press_kettlebell: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules, en tenant un kettlebell dans chaque main à hauteur d\'épaule, paumes tournées vers l\'avant.',
    'Gaine ta sangle abdominale et pousse les kettlebells au-dessus de ta tête, en étendant complètement tes bras.',
    'Marque une pause en haut, puis abaisse lentement les kettlebells pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0541 kettlebell one arm row
  ex_one_arm_row_kettlebell: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules, en tenant un kettlebell d\'une main en prise pronation.',
    'Fléchis légèrement les genoux et bascule vers l\'avant au niveau des hanches en gardant le dos droit et ta sangle abdominale gainée.',
    'Tire le kettlebell vers le haut en direction de ta poitrine en gardant ton coude près de ton corps et en contractant tes omoplates l\'une vers l\'autre.',
    'Marque une pause en haut, puis abaisse lentement le kettlebell pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité, puis change de côté et recommence avec l\'autre bras.',
  ],
  // 0542 kettlebell one arm snatch
  ex_one_arm_snatch_kettlebell: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules, en tenant un kettlebell d\'une main entre tes jambes.',
    'Fléchis légèrement les genoux et bascule au niveau des hanches en abaissant la kettlebell vers le sol.',
    'Étends de manière explosive tes hanches et tes genoux, en utilisant l\'élan pour balancer la kettlebell vers ton épaule.',
    'Lorsque le kettlebell atteint la hauteur des épaules, fais pivoter ta main et propulse-le bien droit au-dessus de la tête en étendant complètement ton bras.',
    'Abaisse le kettlebell entre tes jambes et répète pour le nombre de répétitions souhaité.',
  ],
  // 0548 kettlebell sumo high pull
  ex_sumo_high_pull_kettlebell: [
    'Tiens-toi debout, les pieds plus écartés que la largeur des épaules, les orteils tournés vers l\'extérieur.',
    'Tiens un kettlebell des deux mains devant ton corps, les bras étendus vers le bas.',
    'Fléchis les genoux et abaisse tes hanches en position accroupie en gardant le dos droit.',
    'Pousse sur tes talons et étends explosivement tes hanches et tes genoux, en tirant le kettlebell vers ton menton.',
    'En tirant le kettlebell vers le haut, garde tes coudes hauts et écartés et contracte tes omoplates l\'une vers l\'autre.',
    'Abaisse le kettlebell jusqu\'à la position de départ et répète pour le nombre de répétitions souhaité.',
  ],
  // 0554 kettlebell windmill
  ex_windmill_kettlebell: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules, en tenant un kettlebell dans ta main droite au-dessus de ta tête.',
    'Fais tourner ton pied gauche vers l\'extérieur d\'environ 45 degrés et garde ton pied droit pointé vers l\'avant.',
    'Penche ton torse vers le côté gauche en gardant ton bras droit tendu au-dessus de ta tête et les yeux sur la kettlebell.',
    'Abaisse ton torse aussi bas que possible en gardant ton bras droit tendu et ton bras gauche étendu sur le côté.',
    'Marque une pause, puis reviens à la position de départ en poussant sur ton pied droit et en gainant tes obliques.',
    'Répète le nombre de répétitions souhaité, puis change de côté.',
  ],
  // 0009 assisted chest dip (kneeling)
  ex_chest_dip_assisted: [
    'Règle la machine à la hauteur souhaitée et cale tes genoux sur le coussin.',
    'Saisis les poignées avec les paumes tournées vers le bas et les bras complètement étendus.',
    'Abaisse ton corps en fléchissant tes coudes jusqu\'à ce que le haut de tes bras soit parallèle au sol.',
    'Marque une pause, puis repousse-toi vers le haut jusqu\'à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0259 close-grip push-up
  ex_close_grip_pushup: [
    'Commence en position de planche haute, les mains rapprochées, directement sous les épaules.',
    'Gaine ta sangle abdominale et abaisse ton corps vers le sol, en gardant tes coudes près de tes flancs.',
    'Pousse à travers tes paumes pour étendre tes bras et revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 2368 split squats
  ex_split_squat_bodyweight: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules.',
    'Fais un pas en avant avec un pied et place-le à environ soixante centimètres devant l\'autre pied.',
    'Abaisse ton corps en fléchissant tes genoux et tes hanches, en gardant ton dos droit.',
    'Continue à descendre jusqu\'à ce que ta cuisse avant soit parallèle au sol et que ton genou arrière soit juste au-dessus du sol.',
    'Marque une pause, puis pousse sur ton talon avant pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité, puis change de jambe et recommence.',
  ],
  // 1460 walking lunge
  ex_walking_lunge_bodyweight: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules.',
    'Fais un pas en avant avec la jambe droite, en abaissant ton corps en position de fente.',
    'Garde le torse droit et le genou avant aligné avec la cheville.',
    'Pousse sur ton pied droit et amène ton pied gauche vers l\'avant, en te plaçant en position de fente avec ta jambe gauche.',
    'Continue à alterner les jambes et à avancer en maintenant un rythme contrôlé et régulier.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 1489 sissy squat
  ex_sissy_squat: [
    'Tiens-toi debout, les pieds écartés à la largeur des épaules et les orteils légèrement tournés vers l\'extérieur.',
    'Tiens-toi à un objet stable pour l\'équilibre si nécessaire.',
    'Abaisse lentement ton corps en fléchissant les genoux et en te penchant en arrière, en gardant ton torse droit.',
    'Continue à descendre jusqu\'à ce que tes cuisses soient parallèles au sol ou aussi loin que tu peux confortablement aller.',
    'Marque une pause, puis pousse sur tes talons pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0262 cross body crunch
  ex_cross_body_crunch: [
    'Allonge-toi sur le dos, les genoux fléchis et les pieds à plat au sol.',
    'Place tes mains derrière ta tête avec tes coudes pointés vers l\'extérieur.',
    'En gainant tes abdominaux, soulève le haut de ton corps du sol et tourne pour amener ton coude droit vers ton genou gauche.',
    'Marque une pause en haut, puis abaisse lentement le haut de ton corps pour revenir à la position de départ.',
    'Répète de l\'autre côté en amenant ton coude gauche vers ton genou droit.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0507 jackknife sit-up
  ex_jackknife_sit_up: [
    'Allonge-toi sur le dos, les jambes tendues et les bras au-dessus de la tête.',
    'Gaine ta sangle abdominale et lève tes jambes et ton haut du corps simultanément, en tendant tes mains vers tes orteils.',
    'Marque une pause en haut, puis abaisse lentement tes jambes et le haut de ton corps pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0271 crunch (on stability ball)
  ex_crunch_stability_ball: [
    'Assieds-toi sur le ballon de stabilité, les pieds à plat sur le sol et les genoux fléchis à un angle de 90 degrés.',
    'Allonge-toi en arrière sur le ballon jusqu\'à ce que le bas de ton dos soit soutenu et que le haut de ton corps soit parallèle au sol.',
    'Place tes mains derrière ta tête ou croisées sur ta poitrine.',
    'Gaine tes abdominaux et lève ton haut du corps vers tes genoux, en enroulant ton torse vers l\'avant.',
    'Marque une pause en haut du mouvement, puis abaisse lentement le haut de ton corps pour revenir à la position de départ.',
    'Répète le nombre de répétitions souhaité.',
  ],
  // 0276 dead bug
  ex_dead_bug: [
    'Allonge-toi sur le dos, les bras tendus vers le plafond.',
    'Fléchis les genoux et décolle les jambes du sol en créant un angle de 90 degrés au niveau de tes hanches et de tes genoux.',
    'Gaine ta sangle abdominale et le bas de ton dos pour presser le bas de ton dos contre le sol.',
    'Abaisse lentement ton bras droit et ta jambe gauche vers le sol, en les gardant tendus et suspendus juste au-dessus du sol.',
    'Marque une pause, puis reviens à la position de départ.',
    'Répète le mouvement avec ton bras gauche et ta jambe droite.',
    'Continue à alterner les côtés pour le nombre de répétitions souhaité.',
  ],
  // 0459 flutter kicks
  ex_flutter_kicks: [
    'Allonge-toi sur le dos, les jambes tendues et les mains le long du corps.',
    'Gaine ta sangle abdominale et lève tes jambes du sol d\'environ 15 centimètres.',
    'En gardant les jambes tendues, alterne en levant une jambe légèrement plus haut que l\'autre.',
    'Continue ce mouvement de battement pour le nombre de répétitions souhaité.',
  ],
};
