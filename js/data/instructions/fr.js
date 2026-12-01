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
    'Tenez-vous debout, les pieds écartés à la largeur des épaules, les orteils légèrement tournés vers l\'extérieur.',
    'Tenez la barre en travers du haut de votre dos, en la faisant reposer sur vos trapèzes ou vos deltoïdes postérieurs.',
    'Gainez votre sangle abdominale et gardez votre poitrine relevée pendant que vous commencez à abaisser votre corps.',
    'Fléchissez les genoux et les hanches en poussant vos hanches vers l\'arrière et vers le bas comme si vous vous asseyiez sur une chaise.',
    'Descendez jusqu\'à ce que vos cuisses soient parallèles au sol ou légèrement en dessous.',
    'Gardez les genoux alignés avec les orteils et le poids dans les talons.',
    'Poussez sur vos talons pour vous relever, en étendant vos hanches et vos genoux.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0042 barbell front squat
  ex_front_squat_barbell: [
    'Commencez debout, les pieds écartés à la largeur des épaules, les orteils légèrement tournés vers l\'extérieur.',
    'Tenez la barre devant vos épaules, en la faisant reposer sur votre clavicule et vos épaules.',
    'Gainez votre sangle abdominale et gardez votre poitrine relevée pendant que vous abaissez votre corps en position de squat, en poussant vos hanches vers l\'arrière et en pliant vos genoux.',
    'Descendez jusqu\'à ce que vos cuisses soient parallèles au sol, ou aussi bas que vous pouvez confortablement aller.',
    'Marquez une pause en bas, puis poussez sur vos talons pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0046 barbell hack squat
  ex_hack_squat_barbell: [
    'Commencez debout, les pieds écartés à la largeur des épaules et les orteils légèrement tournés vers l\'extérieur.',
    'Tenez la barre derrière vos jambes, en la faisant reposer sur le haut de vos cuisses.',
    'Abaissez votre corps en fléchissant les genoux et les hanches, en gardant votre dos droit et votre poitrine relevée.',
    'Continuez à descendre jusqu\'à ce que vos cuisses soient parallèles au sol, ou aussi bas que vous pouvez confortablement aller.',
    'Marquez une pause, puis poussez sur vos talons pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0085 barbell romanian deadlift
  ex_romanian_deadlift_barbell: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules et les orteils pointés vers l\'avant.',
    'Tenez la barre en prise pronation, les mains un peu plus écartées que la largeur des épaules.',
    'Fléchissez les hanches en gardant votre dos droit et vos genoux légèrement fléchis.',
    'Abaissez la barre vers le sol, en la gardant près de votre corps.',
    'Sentez l\'étirement dans vos ischio-jambiers en abaissant la barre.',
    'Une fois que vous ressentez un étirement dans vos ischio-jambiers, poussez vos hanches vers l\'avant et redressez-vous.',
    'Contractez vos fessiers en haut du mouvement.',
    'Abaissez la barre jusqu\'à la position de départ et répétez pour le nombre de répétitions souhaité.',
  ],
  // 0032 barbell deadlift
  ex_deadlift_barbell: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules et la barre au sol devant vous.',
    'Fléchissez les genoux et basculez au niveau des hanches pour abaisser votre torse et saisir la barre en prise pronation, les mains légèrement plus écartées que la largeur des épaules.',
    'Gardez le dos droit et la poitrine relevée pendant que vous poussez sur vos talons pour soulever la barre du sol, en étendant vos hanches et vos genoux.',
    'En vous redressant, contractez vos fessiers et gardez votre sangle abdominale gainée.',
    'Abaissez la barre jusqu\'au sol en fléchissant les hanches et les genoux, en gardant votre dos droit.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0117 barbell sumo deadlift
  ex_sumo_deadlift_barbell: [
    'Tenez-vous debout, les pieds plus écartés que la largeur des épaules, les orteils tournés vers l\'extérieur.',
    'Placez une barre au sol devant vous, centrée entre vos pieds.',
    'Fléchissez les genoux et abaissez vos hanches, en gardant le dos droit et la poitrine relevée, pour saisir la barre en prise pronation.',
    'Gainez votre sangle abdominale et poussez sur vos talons pour soulever la barre du sol, en étendant vos hanches et vos genoux simultanément.',
    'En soulevant, gardez votre poitrine ouverte et votre dos droit, et poussez vos hanches vers l\'avant pour bien engager vos fessiers.',
    'Marquez une pause en haut, puis abaissez lentement la barre pour revenir à la position de départ, en gardant le contrôle tout au long du mouvement.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0025 barbell bench press
  ex_bench_press_barbell: [
    'Allongez-vous à plat sur un banc, les pieds à plat au sol et le dos plaqué contre le banc.',
    'Saisissez la barre avec une prise en pronation un peu plus large que la largeur des épaules.',
    'Soulevez la barre du rack et maintenez-la directement au-dessus de votre poitrine, les bras complètement tendus.',
    'Abaissez lentement la barre vers votre poitrine, en gardant vos coudes serrés.',
    'Marquez une pause lorsque la barre touche votre poitrine.',
    'Repoussez la barre vers le haut jusqu\'à la position de départ en étendant vos bras.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0047 barbell incline bench press
  ex_incline_bench_press_barbell: [
    'Installez un banc incliné à un angle de 45 degrés.',
    'Allongez-vous sur le banc, les pieds à plat au sol.',
    'Saisissez la barre avec une prise en pronation, un peu plus large que la largeur des épaules.',
    'Sortez la barre du support et abaissez-la lentement vers votre poitrine, en gardant les coudes à un angle de 45 degrés.',
    'Marquez une pause en bas, puis poussez la barre vers le haut jusqu\'à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0033 barbell decline bench press
  ex_decline_bench_press_barbell: [
    'Allongez-vous sur un banc décliné, les pieds bloqués et la tête plus basse que les hanches.',
    'Saisissez la barre avec une prise en pronation un peu plus large que la largeur des épaules.',
    'Sortez la barre du support et abaissez-la lentement vers votre poitrine, en gardant les coudes rentrés.',
    'Marquez une pause en bas, puis poussez la barre vers le haut jusqu\'à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 1457 barbell standing wide military press
  ex_military_press_barbell: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules et tenez la barre en prise pronation, légèrement plus large que la largeur des épaules.',
    'Soulevez la barre à hauteur des épaules, en gardant vos coudes légèrement devant la barre.',
    'Développez la barre au-dessus de votre tête, en tendant complètement vos bras.',
    'Abaissez la barre à hauteur des épaules et répétez pour le nombre de répétitions souhaité.',
  ],
  // Gros Monsieur
  ex_push_press_barbell: [
    'Barre sur le haut de la poitrine.',
    'Fléchissez légèrement les genoux puis tendez-les d\'un coup pour lancer la barre, et finissez le mouvement avec les bras.',
    'Redescendez la barre sur la poitrine en amortissant.',
  ],
  // 0027 barbell bent over row
  ex_bent_over_row_barbell: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules et les genoux légèrement fléchis.',
    'Penchez-vous vers l\'avant au niveau des hanches en gardant votre dos droit et votre poitrine haute.',
    'Saisissez la barre avec une prise en pronation, les mains un peu plus larges que la largeur des épaules.',
    'Tirez la barre vers le bas de votre poitrine en rétractant vos omoplates et en contractant les muscles de votre dos.',
    'Marquez une pause en haut, puis abaissez lentement la barre pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 3017 barbell pendlay row
  ex_pendlay_row_barbell: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules et les genoux légèrement fléchis.',
    'Penchez-vous vers l\'avant au niveau des hanches en gardant votre dos droit et votre poitrine haute.',
    'Saisissez la barre avec une prise en pronation, un peu plus large que la largeur des épaules.',
    'Tirez la barre vers le haut de votre abdomen, en contractant vos omoplates.',
    'Abaissez la barre jusqu\'à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0120 barbell upright row
  ex_upright_row_barbell: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules et tenez une barre en prise pronation, les mains légèrement plus écartées que la largeur des épaules.',
    'Laissez la barre pendre devant vos cuisses, les bras entièrement tendus.',
    'En gardant le dos droit et la sangle abdominale gainée, expirez et soulevez la barre droit vers votre menton, en menant avec vos coudes.',
    'Marquez une pause en haut, puis inspirez et abaissez lentement la barre pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0031 barbell curl
  ex_bicep_curl_barbell: [
    'Tenez-vous bien droit, les pieds écartés à la largeur des épaules, et tenez une barre en prise supination, les paumes tournées vers l\'avant.',
    'Gardez vos coudes près de votre torse et expirez pendant que vous enroulez les poids en contractant vos biceps.',
    'Continuez à lever la barre jusqu\'à ce que vos biceps soient complètement contractés et que la barre soit à hauteur d\'épaule.',
    'Maintenez la position contractée pendant une brève pause en contractant vos biceps.',
    'Inspirez pendant que vous commencez lentement à abaisser la barre jusqu\'à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0447 ez barbell curl
  ex_ez_curl_barbell: [
    'Tenez-vous bien droit, les pieds écartés à la largeur des épaules, et tenez la barre EZ en prise supination, les paumes tournées vers le haut.',
    'Gardez vos coudes près de votre torse et le haut de vos bras immobile tout au long du mouvement.',
    'Expirez en remontant la barre vers vos épaules, en contractant vos biceps.',
    'Marquez une pause en haut, puis inspirez en abaissant lentement la barre pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0060 barbell lying triceps extension skull crusher
  ex_skullcrusher_barbell: [
    'Allongez-vous à plat sur un banc, les pieds à plat au sol et la tête au bout du banc.',
    'Tenez la barre en prise pronation, les mains écartées à la largeur des épaules, et étendez vos bras droit au-dessus de votre poitrine.',
    'En gardant le haut des bras immobile, abaissez lentement la barre vers votre front en fléchissant vos coudes.',
    'Marquez une pause lorsque la barre est juste au-dessus de votre front, puis étendez vos bras pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0030 barbell close-grip bench press
  ex_close_grip_bench_press_barbell: [
    'Allongez-vous à plat sur un banc, les pieds à plat au sol et le dos plaqué contre le banc.',
    'Saisissez la barre avec une prise serrée, un peu plus étroite que la largeur des épaules.',
    'Sortez la barre du support et abaissez-la lentement vers votre poitrine, en gardant les coudes près du corps.',
    'Marquez une pause lorsque la barre touche votre poitrine.',
    'Repoussez la barre vers le haut jusqu\'à la position de départ en tendant complètement vos bras.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // Gros Monsieur
  ex_hip_thrust_barbell: [
    'Haut du dos calé contre un banc, barre sur le pli des hanches, pieds à plat.',
    'Montez le bassin jusqu\'à aligner épaules, hanches et genoux en serrant les fessiers.',
    'Redescendez sans poser les fesses au sol.',
  ],
  // 0044 barbell good morning
  ex_good_morning_barbell: [
    'Commencez debout, les pieds écartés à la largeur des épaules et la barre posée sur le haut du dos.',
    'En gardant le dos droit et votre sangle abdominale gainée, basculez vers l\'avant au niveau des hanches, en poussant vos fessiers vers l\'arrière comme si vous essayiez de toucher le mur derrière vous avec vos fessiers.',
    'Abaissez votre torse jusqu\'à ce qu\'il soit parallèle au sol, en ressentant un étirement dans vos ischio-jambiers.',
    'Marquez une pause, puis revenez à la position de départ en contractant vos fessiers et en poussant vos hanches vers l\'avant.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 1760 dumbbell goblet squat
  ex_goblet_squat_dumbbell: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules, en tenant un haltère verticalement contre votre poitrine à deux mains.',
    'En gardant la poitrine relevée et la sangle abdominale gainée, abaissez votre corps en position de squat en poussant vos hanches vers l\'arrière et en fléchissant vos genoux.',
    'Continuez à descendre jusqu\'à ce que vos cuisses soient parallèles au sol, ou aussi bas que vous pouvez confortablement aller.',
    'Marquez une pause en bas, puis poussez sur vos talons pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 1459 dumbbell romanian deadlift
  ex_romanian_deadlift_dumbbell: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules, en tenant un haltère dans chaque main en prise pronation.',
    'En gardant le dos droit et votre sangle abdominale gainée, basculez au niveau des hanches et abaissez les haltères vers le sol, en laissant vos genoux se fléchir légèrement.',
    'Abaissez les haltères jusqu\'à ce que vous ressentiez un étirement dans vos ischio-jambiers, puis poussez sur vos talons et gainez vos fessiers pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0289 dumbbell bench press
  ex_dumbbell_press: [
    'Allongez-vous à plat sur un banc, les pieds à plat au sol et le dos plaqué contre le banc.',
    'Tenez un haltère dans chaque main, les paumes tournées vers l\'avant et les bras étendus au-dessus de votre poitrine.',
    'Abaissez lentement les haltères sur les côtés de votre poitrine, en gardant vos coudes à un angle de 90 degrés.',
    'Marquez une pause, puis repoussez les haltères vers le haut jusqu\'à la position de départ, en tendant complètement vos bras.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0314 dumbbell incline bench press
  ex_incline_dumbbell_press: [
    'Installez un banc incliné à un angle de 45 degrés.',
    'Asseyez-vous sur le banc, les pieds à plat sur le sol et le dos pressé fermement contre le banc.',
    'Tenez un haltère dans chaque main, les paumes tournées vers l\'avant, et levez-les à hauteur des épaules.',
    'Abaissez lentement les haltères vers les côtés de votre poitrine, en gardant vos coudes à un angle de 90 degrés.',
    'Repoussez les haltères vers le haut jusqu\'à la position de départ en tendant complètement vos bras.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0308 dumbbell fly
  ex_dumbbell_fly: [
    'Allongez-vous à plat sur un banc avec un haltère dans chaque main, les paumes se faisant face.',
    'Étendez les bras droit au-dessus de la poitrine, avec une légère flexion dans les coudes.',
    'En gardant une légère flexion des coudes, abaissez les bras sur les côtés en un large arc jusqu\'à ressentir un étirement dans la poitrine.',
    'Marquez une pause, puis inversez le mouvement et ramenez les haltères vers le haut jusqu\'à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0426 dumbbell standing overhead press
  ex_shoulder_press_dumbbell: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules, en tenant un haltère dans chaque main à hauteur d\'épaule, paumes tournées vers l\'avant.',
    'Poussez les haltères vers le haut jusqu\'à ce que vos bras soient complètement tendus au-dessus de votre tête.',
    'Marquez une pause en haut, puis abaissez lentement les haltères à hauteur des épaules.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0334 dumbbell lateral raise
  ex_lateral_raise_dumbbell: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules et tenez un haltère dans chaque main, paumes tournées vers votre corps.',
    'Gardez le dos droit et gainez votre sangle abdominale.',
    'Levez vos bras sur les côtés jusqu\'à ce qu\'ils soient parallèles au sol, en gardant une légère flexion dans vos coudes.',
    'Marquez une pause en haut, puis abaissez lentement vos bras pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0310 dumbbell front raise
  ex_front_raise_dumbbell: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules, en tenant un haltère dans chaque main, paumes tournées vers vos cuisses.',
    'En gardant les bras tendus, expirez et levez les haltères devant vous jusqu\'à ce qu\'ils soient à hauteur d\'épaule.',
    'Marquez une pause en haut, puis inspirez et abaissez lentement les haltères pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0293 dumbbell bent over row
  ex_bent_over_row_dumbbell: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules, les genoux légèrement fléchis, et tenez un haltère dans chaque main, paumes tournées vers votre corps.',
    'Penchez-vous vers l\'avant au niveau des hanches en gardant votre dos droit et votre sangle abdominale gainée.',
    'Laissez vos bras pendre droit vers le bas en direction du sol, les coudes légèrement fléchis.',
    'Tirez les haltères vers votre poitrine en contractant vos omoplates l\'une vers l\'autre.',
    'Marquez une pause en haut, puis abaissez lentement les haltères pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0292 dumbbell one arm bent-over row
  ex_dumbbell_row: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules, en tenant un haltère d\'une main, paume tournée vers votre corps.',
    'Fléchissez légèrement les genoux et basculez vers l\'avant au niveau des hanches en gardant le dos droit et votre sangle abdominale gainée.',
    'Laissez l\'haltère pendre droit vers le bas en direction du sol, le bras entièrement tendu.',
    'Tirez l\'haltère vers le haut en direction de votre poitrine, en gardant votre coude près de votre corps et en contractant vos omoplates.',
    'Marquez une pause en haut, puis abaissez lentement l\'haltère pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité, puis changez de côté.',
  ],
  // 0294 dumbbell biceps curl
  ex_bicep_curl_dumbbell: [
    'Tenez-vous bien droit avec un haltère dans chaque main, les paumes tournées vers l\'avant et les bras complètement tendus.',
    'En gardant le haut des bras immobile, expirez et fléchissez les poids en contractant vos biceps.',
    'Continuez à lever les poids jusqu\'à ce que vos biceps soient complètement contractés et que les haltères soient à hauteur d\'épaule.',
    'Maintenez la position contractée pendant une brève pause en contractant vos biceps.',
    'Inspirez et commencez lentement à abaisser les haltères jusqu\'à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0313 dumbbell hammer curl
  ex_hammer_curl_dumbbell: [
    'Tenez-vous bien droit avec un haltère dans chaque main, les paumes tournées vers votre torse.',
    'Gardez vos coudes près de votre torse et tournez les paumes de vos mains jusqu\'à ce qu\'elles soient tournées vers l\'avant.',
    'Ce sera votre position de départ.',
    'Maintenant, en gardant le haut des bras immobile, expirez et enroulez les poids en contractant vos biceps.',
    'Continuez à lever les poids jusqu\'à ce que vos biceps soient complètement contractés et que les haltères soient à hauteur d\'épaule.',
    'Maintenez la position contractée pendant une brève pause en contractant vos biceps.',
    'Ensuite, inspirez et commencez lentement à abaisser les haltères vers la position de départ.',
    'Répétez le nombre de répétitions recommandé.',
  ],
  // 0297 dumbbell concentration curl
  ex_concentration_curl_dumbbell: [
    'Asseyez-vous sur un banc, les jambes écartées et un haltère dans une main, en posant votre coude sur l\'intérieur de votre cuisse.',
    'Étendez complètement votre bras et tenez l\'haltère avec une prise en supination.',
    'En gardant le haut du bras immobile, expirez et fléchissez le poids vers votre épaule en contractant vos biceps.',
    'Continuez à lever l\'haltère jusqu\'à ce que votre biceps soit complètement contracté et que l\'haltère soit à hauteur d\'épaule.',
    'Maintenez la position contractée pendant une brève pause en contractant vos biceps.',
    'Inspirez et abaissez lentement l\'haltère jusqu\'à la position de départ.',
    'Répétez le nombre de répétitions souhaité, puis changez de bras.',
  ],
  // 0333 dumbbell kickback
  ex_tricep_kickback_dumbbell: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules et tenez un haltère dans chaque main.',
    'Fléchissez légèrement les genoux et basculez vers l\'avant au niveau des hanches en gardant le dos droit.',
    'Amenez vos bras près de vos côtés, vos coudes fléchis à un angle de 90 degrés.',
    'Étendez les bras droit vers l\'arrière, en contractant vos triceps en haut du mouvement.',
    'Marquez une pause, puis abaissez lentement les haltères jusqu\'à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 2188 dumbbell seated triceps extension
  ex_tricep_overhead_extension_dumbbell: [
    'Asseyez-vous sur un banc, le dos droit et les pieds à plat sur le sol.',
    'Tenez un haltère des deux mains et étendez les bras droit au-dessus de votre tête.',
    'Pliez vos coudes et abaissez l\'haltère derrière votre tête en gardant le haut de vos bras près de vos oreilles.',
    'Marquez une pause, puis tendez vos bras et revenez à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0336 dumbbell lunge
  ex_lunges_dumbbell: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules, en tenant un haltère dans chaque main.',
    'Faites un pas en avant avec le pied droit, en abaissant votre corps en position de fente.',
    'Gardez le dos droit et la poitrine relevée pendant que vous abaissez votre corps.',
    'Poussez à travers votre talon droit pour revenir à la position de départ.',
    'Répétez avec votre jambe gauche.',
    'Alternez les jambes pour le nombre de répétitions souhaité.',
  ],
  // 0410 dumbbell single leg split squat
  ex_bulgarian_split_squat_dumbbell: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules, en tenant un haltère dans chaque main.',
    'Faites un pas en avant avec un pied et positionnez vos pieds de sorte que le pied avant soit à plat sur le sol et le pied arrière surélevé sur un banc ou une marche.',
    'Abaissez votre corps en fléchissant votre genou et votre hanche avant, en gardant votre genou arrière légèrement fléchi et votre talon arrière décollé du sol.',
    'Continuez à descendre jusqu\'à ce que votre cuisse avant soit parallèle au sol, puis poussez sur votre talon avant pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité, puis changez de jambe et recommencez.',
  ],
  // 2137 dumbbell arnold press
  ex_arnold_press_dumbbell: [
    'Asseyez-vous sur un banc avec dossier et tenez un haltère dans chaque main à hauteur d\'épaule, paumes tournées vers votre corps et coudes fléchis.',
    'Poussez les haltères vers le haut jusqu\'à ce que vos bras soient complètement tendus et vos paumes tournées vers l\'avant.',
    'Tournez vos poignets pendant que vous soulevez, de sorte que vos paumes soient tournées vers l\'avant en haut du mouvement.',
    'Marquez une pause en haut, puis abaissez lentement les haltères pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0308 dumbbell fly
  ex_chest_fly_dumbbell: [
    'Allongez-vous à plat sur un banc avec un haltère dans chaque main, les paumes se faisant face.',
    'Étendez les bras droit au-dessus de la poitrine, avec une légère flexion dans les coudes.',
    'En gardant une légère flexion des coudes, abaissez les bras sur les côtés en un large arc jusqu\'à ressentir un étirement dans la poitrine.',
    'Marquez une pause, puis inversez le mouvement et ramenez les haltères vers le haut jusqu\'à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0439 dumbbell zottman curl
  ex_zottman_curl_dumbbell: [
    'Tenez-vous bien droit avec un haltère dans chaque main, les paumes tournées vers votre corps.',
    'Gardez vos coudes près de votre torse et tournez vos paumes vers l\'avant.',
    'Enroulez les haltères jusqu\'à vos épaules tout en gardant vos bras immobiles.',
    'En haut du mouvement, tournez vos poignets pour que vos paumes soient tournées vers l\'extérieur de votre corps.',
    'Abaissez lentement les haltères vers la position de départ, en tournant vos paumes de nouveau vers votre corps.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0739 sled 45° leg press
  ex_leg_press_machine: [
    'Réglez le siège et le repose-pieds de la machine à traîneau dans une position confortable.',
    'Asseyez-vous sur la machine à traîneau, le dos contre le dossier et les pieds écartés à la largeur des épaules sur la plaque de pied.',
    'Saisissez les poignées sur les côtés du siège pour vous stabiliser.',
    'Poussez le repose-pieds loin de votre corps en étendant vos jambes, en gardant vos talons sur le repose-pieds.',
    'Continuez à pousser jusqu\'à ce que vos jambes soient presque complètement tendues, mais sans verrouiller vos genoux.',
    'Marquez une pause en haut du mouvement, puis abaissez lentement la plateforme vers votre corps en fléchissant vos genoux.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0585 lever leg extension
  ex_leg_extension_machine: [
    'Réglez la hauteur du siège et le dossier de la machine pour les adapter à votre corps.',
    'Asseyez-vous sur la machine, le dos contre le dossier et les pieds sur le coussinet de pied.',
    'Saisissez les poignées ou les barres latérales pour vous stabiliser.',
    'Étendez vos jambes vers l\'avant en tendant les genoux, en soulevant le poids.',
    'Marquez une pause en haut, puis abaissez lentement le poids pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0586 lever lying leg curl
  ex_leg_curl_machine: [
    'Réglez la machine pour l\'adapter à votre corps et sélectionnez le poids souhaité.',
    'Allongez-vous face vers le bas sur la machine, les jambes droites et les talons contre le levier rembourré.',
    'Saisissez les poignées ou les côtés de la machine pour vous stabiliser.',
    'En gardant le haut de votre corps immobile, expirez et fléchissez vos jambes le plus loin possible sans soulever vos hanches du coussin.',
    'Maintenez la position contractée pendant une brève pause en contractant vos ischio-jambiers.',
    'Inspirez et abaissez lentement le levier jusqu\'à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0599 lever seated leg curl
  ex_seated_leg_curl_machine: [
    'Réglez la machine pour l\'adapter à votre corps et asseyez-vous dessus, le dos contre le dossier.',
    'Placez le bas de vos jambes sous le levier rembourré, juste au-dessus de vos chevilles.',
    'Saisissez les poignées sur les côtés de la machine pour vous soutenir.',
    'En gardant le haut de vos jambes immobile, expirez et fléchissez vos jambes vers le haut aussi loin que possible.',
    'Maintenez la position contractée pendant une brève pause en contractant vos ischio-jambiers.',
    'Inspirez et abaissez lentement le levier jusqu\'à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0597 lever seated hip abduction
  ex_hip_abduction_machine: [
    'Réglez la hauteur du siège de sorte que vos genoux forment un angle de 90 degrés.',
    'Asseyez-vous sur la machine, le dos contre le dossier et les pieds sur les repose-pieds.',
    'Placez vos mains sur les poignées latérales pour plus de stabilité.',
    'Sollicitez vos abducteurs et écartez lentement vos jambes, en les éloignant de la ligne médiane de votre corps.',
    'Marquez une pause à la fin du mouvement, puis rapprochez lentement vos jambes l\'une de l\'autre pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0198 cable pulldown
  ex_lat_pulldown_machine: [
    'Réglez la machine de tirage à câble de sorte que le siège soit à une hauteur confortable et que la cale-genoux soit bien fixée.',
    'Asseyez-vous sur le siège, le dos droit et les pieds à plat sur le sol.',
    'Saisissez la barre du câble avec une prise en pronation, un peu plus large que la largeur des épaules.',
    'Penchez-vous légèrement en arrière et gainez votre sangle abdominale.',
    'Tirez la barre du câble vers votre poitrine, en contractant vos omoplates.',
    'Marquez une pause en bas du mouvement, puis relâchez lentement la barre jusqu\'à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 1350 lever seated row
  ex_seated_row_machine: [
    'Réglez la hauteur du siège et les repose-pieds dans une position confortable.',
    'Asseyez-vous sur la machine, la poitrine contre le coussinet et les pieds sur les repose-pieds.',
    'Saisissez les poignées avec une prise en pronation, écartées à la largeur des épaules.',
    'Gardez le dos droit et votre sangle abdominale gainée.',
    'Tirez les poignées vers votre corps en contractant vos omoplates l\'une vers l\'autre.',
    'Marquez une pause au sommet du mouvement.',
    'Relâchez lentement les poignées et revenez à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0577 lever chest press
  ex_chest_press_machine: [
    'Réglez la hauteur du siège et installez-vous sur la machine, le dos bien à plat contre le coussin.',
    'Saisissez les poignées avec une prise en pronation et placez vos coudes à un angle de 90 degrés.',
    'Poussez les poignées vers l\'avant jusqu\'à ce que vos bras soient complètement tendus, en expirant pendant le mouvement.',
    'Marquez une brève pause à la fin du mouvement, puis revenez lentement à la position de départ en inspirant.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0603 lever shoulder press
  ex_shoulder_press_machine: [
    'Réglez la hauteur du siège et installez-vous sur la machine, le dos contre le dossier.',
    'Saisissez les poignées avec une prise en pronation et placez vos mains à hauteur des épaules.',
    'Poussez les poignées vers le haut jusqu\'à ce que vos bras soient complètement tendus, mais ne verrouillez pas vos coudes.',
    'Marquez une pause en haut, puis abaissez lentement les poignées pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0596 lever seated fly
  ex_pec_deck_machine: [
    'Réglez la hauteur du siège et installez-vous sur la machine, le dos contre le coussin.',
    'Saisissez les poignées avec une prise pronation et gardez les coudes légèrement fléchis.',
    'Expirez et poussez les poignées vers l\'avant, en les rapprochant devant votre poitrine.',
    'Marquez une pause, en contractant les muscles de votre poitrine.',
    'Inspirez et revenez lentement à la position de départ, en laissant vos muscles pectoraux s\'étirer.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0227 cable standing fly
  ex_cable_fly_machine: [
    'Fixez les poignées aux câbles à hauteur de la poitrine.',
    'Tenez-vous debout, les pieds écartés à la largeur des épaules, dos à la machine à câble.',
    'Saisissez les poignées avec une prise en pronation, les paumes tournées vers l\'avant.',
    'Avancez légèrement pour créer de la tension dans les câbles.',
    'Gardez votre sangle abdominale gainée et le dos droit tout au long de l\'exercice.',
    'Avec une légère flexion dans vos coudes, ramenez lentement vos bras vers l\'avant et l\'un contre l\'autre devant votre poitrine.',
    'Contractez les muscles de votre poitrine au sommet du mouvement.',
    'Inversez lentement le mouvement, en ramenant les bras à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0861 cable seated row
  ex_cable_row_machine: [
    'Asseyez-vous sur la machine de tirage horizontal, les pieds à plat sur les repose-pieds et les genoux légèrement fléchis.',
    'Saisissez les poignées avec une prise en pronation, en gardant le dos droit et les épaules relâchées.',
    'Tirez les poignées vers votre corps en contractant vos omoplates l\'une vers l\'autre.',
    'Marquez une pause au sommet du mouvement, puis relâchez lentement les poignées pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // Gros Monsieur
  ex_face_pull_machine: [
    'Poulie haute avec une corde, prise paumes face à face.',
    'Tirez la corde vers le visage en écartant les mains et en montant les coudes.',
    'Serrez les omoplates, puis revenez lentement.',
  ],
  // 2285 lever pullover
  ex_pullover_machine: [
    'Réglez le siège et les poignées de la machine à levier dans une position confortable.',
    'Asseyez-vous sur la machine, le dos contre le coussinet, et saisissez les poignées en prise pronation.',
    'Gardez vos bras légèrement fléchis et votre sangle abdominale gainée.',
    'Tirez lentement les poignées vers votre poitrine, en contractant vos grands dorsaux.',
    'Marquez une pause au sommet de la contraction, puis revenez lentement à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0868 cable curl
  ex_cable_curl_machine: [
    'Tenez-vous face à la machine à câble, les pieds écartés à la largeur des épaules.',
    'Saisissez la poignée du câble avec une prise en supination, les paumes tournées vers le haut.',
    'Gardez vos coudes près de vos flancs et le haut de vos bras immobile.',
    'Expirez et remontez l\'accessoire du câble vers vos épaules, en contractant vos biceps.',
    'Marquez une pause en haut du mouvement, en contractant vos biceps.',
    'Inspirez et abaissez lentement l\'accessoire du câble jusqu\'à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0201 cable pushdown
  ex_tricep_pushdown_machine: [
    'Fixez une barre droite à une machine à câble à poulie haute.',
    'Tenez-vous face à la machine, les pieds écartés à la largeur des épaules et les genoux légèrement fléchis.',
    'Saisissez la barre avec une prise en pronation, les mains écartées à la largeur des épaules.',
    'Gardez vos coudes près de vos flancs et le haut de vos bras immobile.',
    'Expirez et poussez la barre vers le bas jusqu\'à ce que vos coudes soient complètement tendus.',
    'Marquez une pause, puis inspirez et ramenez lentement la barre à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0200 cable pushdown (with rope attachment)
  ex_tricep_rope_pushdown_machine: [
    'Fixez une corde à une poulie haute sur une machine à câble.',
    'Tenez-vous face à la machine, les pieds écartés à la largeur des épaules et les genoux légèrement fléchis.',
    'Saisissez la corde avec une prise en pronation, les paumes tournées l\'une vers l\'autre.',
    'Gardez vos coudes près de vos flancs et le haut de vos bras immobile tout au long de l\'exercice.',
    'Expirez et poussez la corde vers le bas en étendant vos coudes jusqu\'à ce que vos bras soient complètement tendus.',
    'Marquez une pause, puis inspirez et revenez lentement à la position de départ en laissant vos coudes fléchir.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 1429 wide grip pull-up
  ex_pullup_wide: [
    'Suspendez-vous à une barre de traction, les paumes tournées vers l\'extérieur et les mains plus écartées que la largeur des épaules.',
    'Gainez votre sangle abdominale et resserrez vos omoplates.',
    'Tirez votre corps vers le haut en direction de la barre jusqu\'à ce que votre menton dépasse la barre.',
    'Abaissez votre corps jusqu\'à la position de départ avec contrôle.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // Gros Monsieur
  ex_pullup_narrow: [
    'Suspendez-vous à la barre, bras tendus, épaules abaissées.',
    'Tirez les coudes vers les hanches jusqu\'à amener le menton au-dessus de la barre, sans élan.',
    'Redescendez en contrôlant jusqu\'à l\'extension complète.',
  ],
  // 0651 pull up (neutral grip)
  ex_pullup_neutral: [
    'Suspendez-vous à une barre de traction avec une prise neutre (paumes tournées l\'une vers l\'autre) et les bras complètement étendus.',
    'Gainez votre sangle abdominale et resserrez vos omoplates.',
    'Tirez votre corps vers le haut en direction de la barre en fléchissant vos coudes et en les entraînant vers le bas en direction de vos hanches.',
    'Continuez à tirer jusqu\'à ce que votre menton soit au-dessus de la barre.',
    'Marquez une pause en haut, puis abaissez lentement votre corps pour revenir à la position de départ avec contrôle.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0251 chest dip
  ex_dips: [
    'Positionnez-vous sur des barres parallèles, les bras complètement tendus et le corps droit.',
    'Abaissez votre corps en fléchissant vos coudes jusqu\'à ce que vos épaules soient sous vos coudes.',
    'Repoussez-vous vers le haut jusqu\'à la position de départ en tendant vos bras.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0814 triceps dip
  ex_dips_bench: [
    'Asseyez-vous au bord d\'un banc ou d\'une chaise, les mains agrippant le bord, doigts pointant vers l\'avant.',
    'Faites glisser vos fesses hors du banc, en soutenant votre poids avec vos mains.',
    'Pliez vos coudes et abaissez votre corps vers le sol en gardant votre dos près du banc.',
    'Marquez une pause en bas, puis poussez-vous vers le haut jusqu\'à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0662 push-up
  ex_pushup: [
    'Commencez en position de planche haute, les mains un peu plus écartées que la largeur des épaules et les pieds joints.',
    'Gainez votre sangle abdominale et abaissez votre corps vers le sol en pliant vos coudes, en gardant votre corps en ligne droite.',
    'Marquez une pause lorsque votre poitrine est juste au-dessus du sol, puis repoussez-vous vers le haut pour revenir à la position de départ en tendant vos bras.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0279 decline push-up
  ex_pushup_decline: [
    'Placez vos mains au sol légèrement plus écartées que la largeur des épaules, avec vos pieds surélevés sur une surface stable.',
    'Gardez votre corps bien aligné de la tête aux pieds, en gainant votre sangle abdominale.',
    'Abaissez votre poitrine vers le sol en fléchissant les coudes, en les gardant près de votre corps.',
    'Poussez à travers vos paumes pour étendre vos bras et revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0493 incline push-up
  ex_pushup_incline: [
    'Placez vos mains sur une surface surélevée, comme un banc ou une marche, légèrement plus écartées que la largeur des épaules.',
    'Étendez vos jambes derrière vous, en appui sur la pointe des pieds, en formant une ligne droite de votre tête à vos talons.',
    'Abaissez votre poitrine vers la surface surélevée en fléchissant les coudes, en gardant votre corps aligné.',
    'Marquez une pause en bas, puis poussez-vous vers le haut jusqu\'à la position de départ en tendant vos bras.',
    'Répétez le nombre de répétitions souhaité.',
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
    'Allongez-vous sur le dos, les genoux fléchis et les pieds à plat au sol.',
    'Placez vos mains derrière votre tête avec vos coudes pointés vers l\'extérieur.',
    'Gainez vos abdominaux et décollez vos épaules du sol, en vous enroulant vers l\'avant en direction de vos genoux.',
    'Marquez une pause en haut, puis abaissez lentement vos épaules pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0003 air bike
  ex_bicycle_crunch: [
    'Allongez-vous sur le dos, les mains placées derrière la tête.',
    'Décollez vos jambes du sol et fléchissez vos genoux à un angle de 90 degrés.',
    'Amenez votre coude droit vers votre genou gauche tout en tendant simultanément votre jambe droite.',
    'Revenez à la position de départ et répétez le mouvement du côté opposé, en amenant votre coude gauche vers votre genou droit tout en tendant votre jambe gauche.',
    'Continuez à alterner les côtés dans un mouvement de pédalage pour le nombre de répétitions souhaité.',
  ],
  // 0620 lying leg raise flat bench
  ex_leg_raise: [
    'Allongez-vous à plat sur un banc plat, le dos plaqué contre lui.',
    'Placez vos mains sous vos fessiers pour vous soutenir.',
    'Gardez les jambes tendues et serrées, et levez-les vers le plafond.',
    'Marquez une pause en haut, puis abaissez lentement vos jambes pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0857 wheel rollerout
  ex_ab_wheel: [
    'Mettez-vous à genoux au sol et placez la roue abdominale devant vous.',
    'Placez vos mains sur les poignées de la roue abdominale et étendez vos bras droit devant vous.',
    'Gainez vos muscles abdominaux et faites rouler lentement la roue vers l\'avant, en gardant le dos droit et les abdominaux contractés.',
    'Continuez à rouler vers l\'avant jusqu\'à ce que votre corps soit complètement étendu et que vos bras soient au-dessus de votre tête.',
    'Marquez une pause, puis faites rouler lentement la roue vers vos genoux, en gardant le contrôle et en gainant vos abdominaux.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 1160 burpee
  ex_burpees: [
    'Commencez en position debout, les pieds écartés à la largeur des épaules.',
    'Abaissez votre corps en position de squat en fléchissant vos genoux et en plaçant vos mains sur le sol devant vous.',
    'Renvoyez vos pieds vers l\'arrière en position de pompe.',
    'Effectuez une pompe, en gardant votre corps aligné.',
    'Ramenez vos pieds en sautant en position de squat.',
    'Sautez vers le haut de manière explosive, en tendant les bras au-dessus de votre tête.',
    'Atterrissez en douceur et redescendez immédiatement en position de squat pour commencer la répétition suivante.',
  ],
  // 0630 mountain climber
  ex_mountain_climbers: [
    'Commencez en position de planche haute, les mains directement sous les épaules et le corps bien aligné.',
    'Gainez votre sangle abdominale et amenez votre genou droit vers votre poitrine, puis changez rapidement et amenez votre genou gauche vers votre poitrine.',
    'Continuez à alterner les jambes dans un mouvement de course en gardant vos hanches basses et votre sangle abdominale gainée.',
    'Maintenez un rythme régulier et respirez de façon régulière pendant tout l\'exercice.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // Gros Monsieur
  ex_squat_bodyweight: [
    'Pieds à la largeur des épaules, bras tendus devant vous pour l\'équilibre.',
    'Descendez en poussant les hanches en arrière, talons au sol, jusqu\'à ce que les cuisses soient au moins à l\'horizontale.',
    'Remontez sans verrouiller brutalement les genoux.',
  ],
  // 3470 forward lunge (male)
  ex_lunges_bodyweight: [
    'Tenez-vous les pieds écartés à la largeur des hanches et les mains sur les hanches.',
    'Faites un grand pas en avant avec le pied droit, en abaissant votre corps en position de fente.',
    'Fléchissez votre genou droit à environ 90 degrés en gardant votre genou aligné avec votre cheville.',
    'Poussez sur votre pied droit et revenez à la position de départ.',
    'Répétez avec votre jambe gauche, en alternant les côtés pour le nombre de répétitions souhaité.',
  ],
  // 0798 stationary bike walk
  ex_stationary_bike_cardio: [
    'Réglez la hauteur et la position du siège sur le vélo stationnaire pour garantir un bon alignement.',
    'Placez vos pieds sur les pédales et fixez-les avec les sangles si elles sont disponibles.',
    'Commencez à pédaler à un rythme confortable, en gardant le dos droit et la sangle abdominale gainée.',
    'Maintenez un rythme régulier et augmentez le niveau de résistance si vous le souhaites.',
    'Continuez à pédaler pendant la durée souhaitée de votre séance de cardio.',
    'Récupérez en réduisant progressivement votre rythme et votre niveau de résistance.',
    'Étirez les muscles de vos jambes après l\'entraînement pour éviter les raideurs et favoriser la récupération.',
  ],
  // 2141 walk elliptical cross trainer
  ex_elliptical_cardio: [
    'Réglez le niveau de résistance et l\'inclinaison du vélo elliptique selon vos réglages souhaités.',
    'Montez sur les pédales de la machine et saisissez légèrement les poignées.',
    'Commencez par pousser avec vos pieds et tirer les poignées vers votre corps.',
    'Continuez ce mouvement en alternant entre pousser et tirer, pour simuler une marche ou une course.',
    'Maintenez un rythme régulier et gardez votre sangle abdominale gainée pendant tout l\'exercice.',
    'Continuez pendant la durée souhaitée de votre séance de cardio.',
    'Diminuez progressivement l\'intensité et la vitesse de la machine avant de descendre.',
  ],
  // 2612 jump rope
  ex_jump_rope_cardio: [
    'Tenez les poignées de la corde à sauter avec vos mains, les paumes tournées vers l\'intérieur.',
    'Tenez-vous debout, les pieds écartés à la largeur des épaules et les genoux légèrement fléchis.',
    'Faites passer la corde au-dessus de votre tête et sautez par-dessus lorsqu\'elle arrive vers vos pieds.',
    'Atterrissez en douceur sur la pointe des pieds et répétez le saut lorsque la corde revient.',
    'Continuez à sauter pendant la durée ou le nombre de répétitions souhaité.',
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
    'Tenez-vous debout, les pieds écartés à la largeur des épaules et tenez la barre en prise pronation, légèrement plus large que la largeur des épaules.',
    'Soulevez la barre à hauteur des épaules, en gardant vos coudes légèrement devant la barre.',
    'Développez la barre au-dessus de votre tête, en tendant complètement vos bras.',
    'Abaissez la barre à hauteur des épaules et répétez pour le nombre de répétitions souhaité.',
  ],
  // 0091 barbell seated overhead press
  ex_seated_overhead_press_barbell: [
    'Asseyez-vous sur un banc, le dos droit et les pieds à plat sur le sol.',
    'Tenez la barre en prise pronation, un peu plus écartée que la largeur des épaules.',
    'Soulevez la barre du rack et amenez-la à hauteur des épaules, les coudes fléchis et les paumes tournées vers l\'avant.',
    'Développez la barre au-dessus de votre tête en tendant complètement vos bras.',
    'Marquez une pause en haut, puis abaissez lentement la barre à hauteur des épaules.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0122 barbell wide bench press
  ex_bench_press_wide_grip_barbell: [
    'Allongez-vous à plat sur un banc, les pieds à plat au sol et le dos plaqué contre le banc.',
    'Saisissez la barre avec une prise large, un peu plus large que la largeur des épaules.',
    'Soulevez la barre du rack et maintenez-la directement au-dessus de votre poitrine, les bras complètement tendus.',
    'Abaissez lentement la barre vers votre poitrine, en gardant vos coudes légèrement écartés.',
    'Marquez une pause lorsque la barre touche votre poitrine, puis repoussez-la vers le haut pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0069 barbell overhead squat
  ex_overhead_squat_barbell: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules et les orteils légèrement tournés vers l\'extérieur.',
    'Tenez la barre en prise large, en la positionnant au-dessus de la tête, les bras complètement étendus.',
    'Gainez votre sangle abdominale et abaissez votre corps en position de squat, en gardant votre poitrine relevée et vos genoux alignés au-dessus de vos orteils.',
    'Marquez une pause en bas, puis poussez sur vos talons pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0127 barbell zercher squat
  ex_zercher_squat_barbell: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules et les orteils légèrement tournés vers l\'extérieur.',
    'Tenez la barre au creux de vos coudes, vos mains agrippant la barre pour la stabilité.',
    'Gainez votre sangle abdominale et gardez votre poitrine relevée pendant que vous abaissez vos hanches vers l\'arrière et le bas en position de squat.',
    'Gardez les genoux alignés avec les orteils et le poids dans les talons.',
    'Marquez une pause en bas du squat, puis poussez sur vos talons pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0054 barbell lunge
  ex_lunge_barbell: [
    'Commencez debout, les pieds écartés à la largeur des épaules et une barre posée sur le haut du dos.',
    'Faites un pas en avant avec le pied droit, en gardant le torse bien droit.',
    'Abaissez votre corps en fléchissant votre genou droit jusqu\'à ce que votre cuisse soit parallèle au sol.',
    'Poussez à travers votre talon droit pour revenir à la position de départ.',
    'Répétez avec votre jambe gauche, en alternant les jambes pour le nombre de répétitions souhaité.',
  ],
  // 0116 barbell straight leg deadlift
  ex_stiff_leg_deadlift_barbell: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules et les orteils pointés vers l\'avant.',
    'Tenez la barre en prise pronation, les mains un peu plus écartées que la largeur des épaules.',
    'Fléchissez vos hanches et abaissez la barre vers le sol en gardant votre dos droit et vos genoux légèrement fléchis.',
    'Abaissez la barre jusqu\'à ce que vous ressentiez un étirement dans vos ischio-jambiers.',
    'Contractez vos ischio-jambiers et vos fessiers pour ramener la barre vers le haut en position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0074 barbell rack pull
  ex_rack_pull_barbell: [
    'Installez une barre sur un rack à hauteur de genou.',
    'Tenez-vous debout, les pieds écartés à la largeur des épaules, les orteils légèrement tournés vers l\'extérieur.',
    'Fléchissez les hanches et les genoux pour descendre et saisissez la barre en prise pronation, les mains écartées à la largeur des épaules.',
    'Gainez votre sangle abdominale et soulevez la barre en étendant vos hanches et vos genoux, en ramenant vos épaules en arrière et en contractant vos fessiers en haut.',
    'Abaissez la barre jusqu\'à la position de départ en fléchissant les hanches et les genoux.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0811 trap bar deadlift
  ex_trap_bar_deadlift: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules et la barre trap au sol devant vous.',
    'Fléchissez les hanches et les genoux pour descendre et saisissez les poignées de la barre trap en prise pronation.',
    'Gardez le dos droit et la poitrine relevée pendant que vous commencez à soulever la barre trap du sol en étendant vos hanches et vos genoux.',
    'En soulevant, concentrez-vous sur la poussée dans vos talons et contractez vos fessiers en haut du mouvement.',
    'Abaissez la barre trap jusqu\'au sol en fléchissant les hanches et les genoux, en gardant votre dos droit tout au long du mouvement.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0118 barbell reverse grip bent over row
  ex_bent_over_row_underhand_barbell: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules et les genoux légèrement fléchis.',
    'Tenez une barre avec une prise en pronation, les paumes tournées vers le bas, et les mains légèrement plus écartées que la largeur des épaules.',
    'Penchez-vous vers l\'avant au niveau des hanches en gardant votre dos droit et votre poitrine haute, jusqu\'à ce que votre torse soit presque parallèle au sol.',
    'Tirez la barre vers le bas de votre poitrine, en contractant vos omoplates.',
    'Marquez une pause en haut, puis abaissez lentement la barre pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0095 barbell shrug
  ex_shrug_barbell: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules et tenez une barre devant vous en prise pronation.',
    'Gardez vos bras tendus et votre dos droit tout au long de l\'exercice.',
    'Montez vos épaules vers vos oreilles aussi haut que possible, en contractant vos trapèzes en haut.',
    'Maintenez un moment, puis abaissez lentement vos épaules jusqu\'à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0041 barbell front raise
  ex_front_raise_barbell: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules et tenez une barre devant vos cuisses en prise pronation.',
    'Gardez vos bras tendus et levez la barre vers l\'avant et vers le haut jusqu\'à ce qu\'elle atteigne le niveau des épaules.',
    'Marquez une pause en haut, puis abaissez lentement la barre pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0070 barbell preacher curl
  ex_preacher_curl_barbell: [
    'Asseyez-vous sur un banc à prêcheur, le haut de vos bras posé sur le coussin et votre poitrine contre le support.',
    'Saisissez la barre avec une prise en supination, un peu plus large que la largeur des épaules.',
    'En gardant le haut des bras immobile, expirez et fléchissez la barre vers vos épaules.',
    'Marquez une pause en haut, en contractant vos biceps.',
    'Inspirez et abaissez lentement la barre jusqu\'à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0080 barbell reverse curl
  ex_reverse_curl_barbell: [
    'Tenez-vous bien droit, les pieds écartés à la largeur des épaules, et tenez une barre en prise pronation, les paumes tournées vers le bas.',
    'Gardez le haut des bras immobile et expirez en fléchissant la barre vers le haut, en contractant vos biceps.',
    'Continuez à lever la barre jusqu\'à ce que vos biceps soient complètement contractés et que la barre soit à hauteur d\'épaule.',
    'Maintenez la position contractée pendant une brève pause en contractant vos biceps.',
    'Inspirez pendant que vous abaissez lentement la barre jusqu\'à la position de départ, en gardant le haut de vos bras immobile.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0126 barbell wrist curl
  ex_wrist_curl_barbell: [
    'Asseyez-vous sur un banc, les pieds à plat sur le sol et vos avant-bras posés sur vos cuisses, en tenant une barre avec une prise en supination.',
    'Laissez la barre rouler jusqu\'au bout de vos doigts en gardant vos poignets droits.',
    'Enroulez lentement la barre vers vos avant-bras en fléchissant les poignets.',
    'Marquez une pause en haut, puis abaissez lentement la barre pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0092 barbell seated overhead triceps extension
  ex_triceps_extension_barbell: [
    'Asseyez-vous sur un banc, le dos droit et les pieds à plat sur le sol.',
    'Tenez une barre avec une prise en pronation, les mains écartées à la largeur des épaules, et levez-la au-dessus de votre tête.',
    'Abaissez la barre derrière votre tête en fléchissant vos coudes, en gardant le haut de vos bras près de votre tête.',
    'Marquez une pause, puis étendez vos bras pour ramener la barre vers le haut à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 1372 barbell standing calf raise
  ex_standing_calf_raise_barbell: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules et placez une barre en travers du haut de votre dos.',
    'Levez vos talons du sol aussi haut que possible en utilisant uniquement la pointe des pieds.',
    'Marquez une pause en haut, puis abaissez lentement vos talons pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 3305 barbell thruster
  ex_thruster_barbell: [
    'Commencez debout, les pieds écartés à la largeur des épaules, en tenant une barre à hauteur des épaules en prise pronation.',
    'Descendez en position de squat en fléchissant vos genoux et en poussant vos hanches vers l\'arrière.',
    'Une fois au bas du squat, poussez explosivement sur vos talons pour vous relever tout en poussant simultanément la barre au-dessus de votre tête.',
    'Abaissez la barre à hauteur des épaules en redescendant en position de squat.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0648 power clean
  ex_power_clean: [
    'Commencez avec la barre au sol devant vous, les pieds écartés à la largeur des épaules.',
    'Penchez-vous et saisissez la barre en prise pronation, légèrement plus large que la largeur des épaules.',
    'Gardez le dos droit et la poitrine relevée pendant que vous soulevez la barre du sol, en étendant vos hanches et vos genoux.',
    'Lorsque la barre atteint le milieu de vos cuisses, tirez-la vers le haut de façon explosive en haussant les épaules et en tirant vos coudes haut et vers les côtés.',
    'Lorsque la barre atteint son point le plus haut, glissez-vous rapidement en dessous en faisant pivoter vos coudes et en réceptionnant la barre sur vos épaules en position de front squat.',
    'Redressez-vous avec la barre, en étendant complètement les hanches et les genoux.',
    'Abaissez la barre jusqu\'à la position de départ, en gardant le contrôle du poids tout au long du mouvement.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0776 snatch pull
  ex_snatch_barbell: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules et la barre au sol devant vous.',
    'Fléchissez les genoux et basculez au niveau des hanches pour descendre en position accroupie, en saisissant la barre en prise pronation.',
    'Gardez le dos droit et la poitrine relevée pendant que vous poussez sur vos talons pour soulever la barre du sol, en étendant vos hanches et vos genoux.',
    'Lorsque la barre atteint la hauteur des hanches, tirez-la vers le haut de façon explosive en haussant les épaules et en tirant vos coudes haut et vers les côtés.',
    'Lorsque la barre atteint son point le plus haut, glissez-vous rapidement en dessous en vous tirant dans une position de squat profond.',
    'Réceptionnez la barre au-dessus de votre tête avec les bras complètement tendus et les genoux fléchis.',
    'Redressez-vous en étendant les hanches et les genoux, en gardant la barre au-dessus de la tête.',
    'Abaissez la barre jusqu\'à la position de départ en inversant le mouvement.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0301 dumbbell decline bench press
  ex_decline_bench_press_dumbbell: [
    'Allongez-vous sur un banc décliné, les pieds bloqués et la tête plus basse que les hanches.',
    'Tenez un haltère dans chaque main et étendez les bras droit au-dessus de votre poitrine, les paumes tournées vers l\'avant.',
    'Abaissez lentement les haltères sur les côtés de votre poitrine, en gardant vos coudes à un angle de 90 degrés.',
    'Repoussez les haltères vers le haut jusqu\'à la position de départ en tendant complètement vos bras.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0319 dumbbell incline fly
  ex_incline_chest_fly_dumbbell: [
    'Réglez un banc incliné à un angle de 45 degrés.',
    'Asseyez-vous sur le banc avec un haltère dans chaque main, paumes tournées l\'une vers l\'autre.',
    'Allongez-vous sur le dos sur le banc et poussez les haltères vers le haut jusqu\'à la position de départ, directement au-dessus de votre poitrine.',
    'Abaissez les haltères sur les côtés en un large arc de cercle jusqu\'à ce que vous ressentiez un étirement dans votre poitrine.',
    'Marquez une pause, puis contractez vos muscles pectoraux pour ramener les haltères vers le haut jusqu\'à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0375 dumbbell pullover
  ex_pullover_dumbbell: [
    'Allongez-vous à plat sur un banc, la tête à une extrémité et les pieds au sol.',
    'Tenez un haltère des deux mains et étendez les bras droit au-dessus de votre poitrine.',
    'En gardant une légère flexion des coudes, abaissez lentement l\'haltère derrière votre tête jusqu\'à ressentir un étirement dans la poitrine et les épaules.',
    'Marquez une pause, puis ramenez l\'haltère à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0383 dumbbell reverse fly
  ex_reverse_fly_dumbbell: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules et tenez un haltère dans chaque main.',
    'Fléchissez légèrement les genoux et basculez vers l\'avant au niveau des hanches en gardant le dos droit.',
    'Étendez les bras droit vers le bas devant vous, les paumes tournées l\'une vers l\'autre.',
    'En gardant une légère flexion des coudes, levez les bras sur les côtés jusqu\'à ce qu\'ils soient parallèles au sol.',
    'Marquez une pause en haut, puis abaissez lentement vos bras pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0406 dumbbell shrug
  ex_shrug_dumbbell: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules et tenez un haltère dans chaque main, paumes tournées vers votre corps.',
    'Gardez vos bras tendus et laissez les haltères pendre le long de vos flancs.',
    'Levez vos épaules aussi haut que possible, comme si vous essayiez de toucher vos oreilles avec vos épaules.',
    'Maintenez la contraction une seconde, puis abaissez lentement vos épaules jusqu\'à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0437 dumbbell upright row
  ex_upright_row_dumbbell: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules, en tenant un haltère dans chaque main en prise pronation.',
    'Laissez les haltères pendre devant vos cuisses, les bras entièrement tendus.',
    'En gardant le dos droit et votre sangle abdominale gainée, expirez et soulevez les haltères droit vers votre menton, en menant avec vos coudes.',
    'Marquez une pause en haut, puis inspirez et abaissez lentement les haltères pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0327 dumbbell incline row
  ex_incline_row_dumbbell: [
    'Installez un banc incliné à un angle de 45 degrés.',
    'Saisissez un haltère dans chaque main et asseyez-vous sur le banc, la poitrine contre l\'inclinaison.',
    'Étendez complètement vos bras, en laissant les haltères pendre droit vers le bas depuis vos épaules.',
    'Tirez les haltères vers votre poitrine en contractant vos omoplates l\'une vers l\'autre.',
    'Marquez une pause en haut, puis abaissez lentement les haltères pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0300 dumbbell deadlift
  ex_deadlift_dumbbell: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules, les orteils pointés vers l\'avant.',
    'Tenez un haltère dans chaque main, les paumes tournées vers votre corps, les bras étendus vers le bas.',
    'Fléchissez vos hanches et vos genoux en abaissant les haltères vers le sol tout en gardant votre dos droit.',
    'Poussez à travers vos talons et étendez vos hanches et vos genoux, en ramenant les haltères vers le haut jusqu\'à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0432 dumbbell stiff leg deadlift
  ex_stiff_leg_deadlift_dumbbell: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules, en tenant un haltère dans chaque main en prise pronation.',
    'En gardant le dos droit et votre sangle abdominale gainée, basculez au niveau des hanches et abaissez les haltères vers le sol, en permettant une légère flexion des genoux.',
    'Abaissez les haltères jusqu\'à ce que vous ressentiez un étirement dans vos ischio-jambiers, puis contractez vos fessiers et poussez sur vos talons pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0413 dumbbell squat
  ex_squat_dumbbell: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules, en tenant un haltère dans chaque main le long du corps.',
    'En gardant la poitrine relevée et la sangle abdominale gainée, abaissez votre corps en fléchissant les genoux et les hanches, comme si vous vous asseyiez sur une chaise.',
    'Continuez à descendre jusqu\'à ce que vos cuisses soient parallèles au sol, ou aussi bas que vous pouvez confortablement aller.',
    'Marquez une pause en bas, puis poussez sur vos talons pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0417 dumbbell standing calf raise
  ex_standing_calf_raise_dumbbell: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules, en tenant un haltère dans chaque main.',
    'Levez vos talons du sol aussi haut que possible en utilisant vos mollets.',
    'Marquez une pause en haut, puis abaissez lentement vos talons pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0318 dumbbell incline curl
  ex_incline_curl_dumbbell: [
    'Réglez un banc incliné à un angle de 45 degrés et asseyez-vous dessus avec un haltère dans chaque main, paumes tournées vers l\'avant.',
    'Posez le haut de vos bras sur le banc incliné et laissez vos coudes pendre vers le bas, en étendant complètement vos bras.',
    'En gardant le haut des bras immobile, expirez et fléchissez les poids en contractant vos biceps.',
    'Continuez à lever les haltères jusqu\'à ce que vos biceps soient complètement contractés et que les haltères soient à hauteur d\'épaule.',
    'Maintenez la position contractée pendant une brève pause en contractant vos biceps.',
    'Inspirez et commencez lentement à abaisser les haltères jusqu\'à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0372 dumbbell preacher curl
  ex_preacher_curl_dumbbell: [
    'Asseyez-vous sur un banc à prêcheur, le haut de vos bras posé sur le coussin et votre poitrine contre celui-ci.',
    'Tenez un haltère dans chaque main, les paumes tournées vers le haut et les bras complètement étendus.',
    'En gardant le haut des bras immobile, expirez et fléchissez les poids en contractant vos biceps.',
    'Continuez à lever les haltères jusqu\'à ce que vos biceps soient complètement contractés et que les haltères soient à hauteur d\'épaule.',
    'Maintenez la position contractée pendant une brève pause en contractant vos biceps.',
    'Inspirez et commencez lentement à abaisser les haltères jusqu\'à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0382 dumbbell revers grip biceps curl
  ex_reverse_curl_dumbbell: [
    'Tenez-vous bien droit avec un haltère dans chaque main, les paumes tournées vers le bas et les bras complètement tendus.',
    'En gardant le haut des bras immobile, expirez et fléchissez les poids en contractant vos biceps.',
    'Continuez à lever les poids jusqu\'à ce que vos biceps soient complètement contractés et que les haltères soient à hauteur d\'épaule.',
    'Maintenez la position contractée pendant une brève pause en contractant vos biceps.',
    'Inspirez et commencez lentement à abaisser les haltères jusqu\'à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0401 dumbbell seated palms up wrist curl
  ex_seated_palms_up_wrist_curl_dumbbell: [
    'Asseyez-vous sur un banc, les pieds à plat sur le sol, et tenez un haltère dans chaque main, paumes tournées vers le haut.',
    'Posez vos avant-bras sur vos cuisses, en laissant vos poignets dépasser du bord.',
    'Enroulez lentement vos poignets vers le haut, en contractant vos avant-bras en haut du mouvement.',
    'Marquez une pause, puis abaissez vos poignets jusqu\'à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0351 dumbbell lying triceps extension
  ex_skullcrusher_dumbbell: [
    'Allongez-vous à plat sur un banc avec un haltère dans chaque main, les paumes se faisant face.',
    'Étendez les bras droit au-dessus de la poitrine, en gardant les coudes près du corps.',
    'Abaissez les haltères vers votre front, en fléchissant vos coudes.',
    'Marquez une pause, puis étendez vos bras vers le haut pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0407 dumbbell side bend
  ex_side_bend_dumbbell: [
    'Tenez-vous bien droit, les pieds écartés à la largeur des épaules, et tenez un haltère dans une main, en le laissant pendre le long de votre côté.',
    'En gardant le dos droit et votre sangle abdominale gainée, penchez-vous lentement sur le côté au niveau de la taille vers le côté opposé de l\'haltère, en abaissant le poids aussi loin que vous pouvez confortablement.',
    'Marquez une pause, puis revenez lentement à la position de départ.',
    'Répétez le nombre de répétitions souhaité, puis changez de côté et recommencez.',
  ],
  // 2133 farmers walk
  ex_farmers_walk_dumbbell: [
    'Tenez-vous bien droit avec un haltère dans chaque main, les paumes tournées vers vos côtés.',
    'Gardez le dos droit et vos épaules en arrière.',
    'Faites de petits pas contrôlés vers l\'avant, en gardant une posture bien droite.',
    'Continuez à marcher sur la distance ou le temps souhaité.',
    'Pour terminer, arrêtez de marcher et abaissez prudemment les haltères le long de vos flancs.',
  ],
  // 0743 sled hack squat
  ex_hack_squat_machine: [
    'Réglez la machine à traîneau dans une position confortable pour votre taille.',
    'Tenez-vous debout, les pieds écartés à la largeur des épaules sur la plateforme, les orteils légèrement tournés vers l\'extérieur.',
    'Tenez-vous aux poignées ou aux barres pour la stabilité.',
    'Abaissez votre corps en fléchissant vos genoux et vos hanches, en gardant votre dos droit et votre poitrine relevée.',
    'Continuez à descendre jusqu\'à ce que vos cuisses soient parallèles au sol ou légèrement en dessous.',
    'Marquez une pause, puis poussez sur vos talons pour ramener votre corps vers le haut jusqu\'à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0605 lever standing calf raise
  ex_standing_calf_raise_machine: [
    'Réglez la machine à votre hauteur et tenez-vous debout, les pieds écartés à la largeur des épaules.',
    'Placez vos épaules sous les coussins et tenez les poignées pour plus de stabilité.',
    'Levez vos talons aussi haut que possible en étendant vos chevilles.',
    'Marquez une pause en haut, puis abaissez lentement vos talons pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0594 lever seated calf raise
  ex_seated_calf_raise_machine: [
    'Réglez la hauteur du siège de sorte que vos genoux soient légèrement fléchis et que vos pieds soient à plat sur le repose-pieds.',
    'Placez vos orteils sur le repose-pieds, les talons dans le vide.',
    'Saisissez les poignées ou les côtés du siège pour vous stabiliser.',
    'Poussez sur la plante de vos pieds pour lever vos talons aussi haut que possible.',
    'Marquez une pause en haut, puis abaissez lentement vos talons pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 1391 sled calf press on leg press
  ex_calf_press_on_leg_press: [
    'Réglez le siège de la presse à jambes de sorte que vos genoux soient légèrement fléchis lorsque vos pieds sont sur le traîneau.',
    'Placez vos pieds écartés à la largeur des épaules sur le traîneau, les orteils pointés vers l\'avant.',
    'Relâchez les poignées de sécurité et poussez la machine à traîneau loin de vous en étendant vos genoux et vos chevilles.',
    'Marquez une pause en haut du mouvement, puis abaissez lentement le traîneau en fléchissant vos genoux et vos chevilles.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0598 lever seated hip adduction
  ex_hip_adductor_machine: [
    'Réglez la hauteur du siège et installez-vous sur la machine, le dos contre le dossier.',
    'Placez vos pieds sur les repose-pieds et saisissez les poignées pour la stabilité.',
    'Sollicitez vos muscles adducteurs et rapprochez lentement vos jambes, en contractant l\'intérieur de vos cuisses.',
    'Marquez une pause au sommet de la contraction, puis revenez lentement à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0573 lever back extension
  ex_back_extension_machine: [
    'Réglez la machine pour l\'adapter à votre taille et à votre amplitude de mouvement.',
    'Asseyez-vous sur la machine, le dos contre le coussinet et les pieds bien calés.',
    'Placez vos mains sur les poignées ou les barres de prise.',
    'Gainez votre sangle abdominale et penchez-vous lentement en avant, en laissant votre dos s\'arrondir légèrement.',
    'Marquez une pause en position basse, en ressentant un étirement dans le bas de votre dos.',
    'En utilisant les muscles de votre dos, relevez lentement votre torse vers la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 1299 lever incline chest press
  ex_incline_chest_press_machine: [
    'Réglez le siège et le dossier de la machine à levier dans une position confortable.',
    'Asseyez-vous sur la machine, le dos contre le dossier et les pieds à plat sur le sol.',
    'Saisissez les poignées avec une prise en pronation et placez vos mains légèrement plus écartées que la largeur des épaules.',
    'Poussez les poignées vers l\'avant et loin de votre corps jusqu\'à ce que vos bras soient complètement tendus.',
    'Marquez une pause, puis pliez lentement vos coudes et ramenez les poignées vers votre poitrine.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0584 lever lateral raise
  ex_lateral_raise_machine: [
    'Réglez la hauteur du siège et installez-vous sur la machine, le dos contre le coussin.',
    'Saisissez les poignées avec une prise en pronation et gardez les bras tendus.',
    'Expirez et levez vos bras sur les côtés jusqu\'à ce qu\'ils soient parallèles au sol.',
    'Marquez une pause en haut, puis inspirez et abaissez lentement vos bras pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0602 lever seated reverse fly
  ex_reverse_fly_machine: [
    'Réglez la hauteur du siège et installez-vous sur la machine, la poitrine contre le coussin et les pieds à plat sur le sol.',
    'Saisissez les poignées avec une prise en pronation et gardez les bras légèrement fléchis.',
    'Expirez et resserrez vos omoplates en tirant les poignées vers l\'arrière et vers l\'extérieur, loin de votre corps.',
    'Marquez une pause au sommet de la contraction, puis inspirez et revenez lentement à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0604 lever shrug
  ex_shrug_machine: [
    'Réglez la hauteur du siège et installez-vous sur la machine à levier, le dos contre le coussin.',
    'Saisissez les poignées avec une prise en pronation et gardez les bras tendus.',
    'En gardant le dos droit, levez vos épaules vers vos oreilles le plus haut possible.',
    'Maintenez la contraction un moment, puis abaissez lentement vos épaules jusqu\'à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0575 lever bicep curl
  ex_bicep_curl_machine: [
    'Réglez la hauteur du siège et installez-vous sur la machine, le dos contre le coussin.',
    'Saisissez les poignées avec une prise en supination, les paumes tournées vers le haut, et gardez les coudes près de vos flancs.',
    'Expirez et remontez les poignées vers le haut, en contractant vos biceps.',
    'Marquez une pause en haut du mouvement, en contractant vos biceps.',
    'Inspirez et abaissez lentement les poignées jusqu\'à la position de départ, en tendant complètement les bras.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0592 lever preacher curl
  ex_preacher_curl_machine: [
    'Réglez la hauteur du siège et installez-vous sur la machine à levier.',
    'Placez le haut de vos bras sur le coussin et saisissez les poignées en prise supination.',
    'Gardez le dos droit et vos coudes positionnés sur le coussin.',
    'Expirez et remontez vos avant-bras vers le haut de vos bras, en contractant vos biceps.',
    'Marquez une pause en haut du mouvement, en contractant vos biceps.',
    'Inspirez et abaissez lentement les poignées jusqu\'à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0607 lever triceps extension
  ex_triceps_extension_machine: [
    'Réglez la hauteur du siège et installez-vous sur la machine, le dos contre le coussin.',
    'Saisissez les poignées avec une prise en pronation et étendez complètement les bras devant vous.',
    'En gardant le haut des bras immobile, abaissez lentement les poignées vers votre front en fléchissant vos coudes.',
    'Marquez une pause en bas, puis poussez les poignées vers le haut jusqu\'à la position de départ en tendant vos bras.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 1452 lever seated crunch
  ex_crunch_machine: [
    'Asseyez-vous sur la machine à levier, le dos contre le coussinet et les pieds à plat sur le sol.',
    'Saisissez les poignées ou placez vos mains sur les coussins latéraux pour vous soutenir.',
    'Gainez vos abdominaux et penchez-vous lentement en arrière, en laissant le coussin bouger avec vous.',
    'Une fois le haut de votre corps à un angle de 45 degrés, contractez vos abdominaux et enroulez-vous vers l\'avant, en amenant votre poitrine vers vos genoux.',
    'Marquez une pause en haut, puis relâchez lentement et revenez à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0770 smith squat
  ex_squat_smith: [
    'Réglez la machine Smith avec la barre à une hauteur appropriée pour votre squat.',
    'Tenez-vous debout, les pieds écartés à la largeur des épaules, les orteils légèrement tournés vers l\'extérieur.',
    'Positionnez-vous sous la barre, en la faisant reposer sur le haut de vos trapèzes et vos épaules.',
    'Saisissez la barre avec une prise large, légèrement plus écartée que la largeur des épaules.',
    'Gainez votre sangle abdominale et sortez la barre du rack, en reculant pour dégager le support.',
    'En gardant la poitrine relevée et le dos droit, amorcez le squat en fléchissant les hanches et les genoux.',
    'Abaissez votre corps jusqu\'à ce que vos cuisses soient parallèles au sol ou légèrement en dessous.',
    'Marquez une pause en bas, puis poussez sur vos talons pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0748 smith bench press
  ex_bench_press_smith: [
    'Réglez la hauteur de la barre de la machine Smith à hauteur de la poitrine.',
    'Allongez-vous à plat sur le banc, les pieds fermement ancrés au sol.',
    'Saisissez la barre avec une prise en pronation légèrement plus écartée que la largeur des épaules.',
    'Sortez la barre du support et abaissez-la vers votre poitrine, en gardant les coudes rentrés.',
    'Marquez une pause lorsque la barre touche votre poitrine.',
    'Repoussez la barre vers le haut jusqu\'à la position de départ en tendant complètement vos bras.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0757 smith incline bench press
  ex_incline_bench_press_smith: [
    'Réglez le banc sur une inclinaison de 30 à 45 degrés.',
    'Asseyez-vous sur le banc, le dos bien à plat contre le coussin et les pieds fermement au sol.',
    'Saisissez la barre avec une prise en pronation un peu plus large que la largeur des épaules.',
    'Sortez la barre du support et abaissez-la lentement vers le haut de votre poitrine, en gardant les coudes légèrement rentrés.',
    'Marquez une pause en bas, puis poussez la barre vers le haut jusqu\'à la position de départ, en tendant complètement vos bras.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0766 smith shoulder press
  ex_overhead_press_smith: [
    'Réglez la hauteur du siège et installez-vous sur la machine Smith, les pieds écartés à la largeur des épaules.',
    'Saisissez la barre avec une prise en pronation, un peu plus large que la largeur des épaules.',
    'Soulevez la barre du rack et positionnez-la à hauteur des épaules, les coudes fléchis et les paumes tournées vers l\'avant.',
    'Poussez la barre vers le haut jusqu\'à ce que vos bras soient complètement tendus au-dessus de votre tête.',
    'Marquez une pause en haut, puis abaissez lentement la barre à hauteur des épaules.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0767 smith shrug
  ex_shrug_smith: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules et les genoux légèrement fléchis.',
    'Saisissez la barre avec une prise en pronation, les mains un peu plus larges que la largeur des épaules.',
    'Gardez vos bras tendus et vos épaules relâchées.',
    'Montez vos épaules vers vos oreilles, en contractant vos trapèzes en haut.',
    'Maintenez un moment, puis abaissez lentement vos épaules jusqu\'à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0773 smith standing leg calf raise
  ex_standing_calf_raise_smith: [
    'Réglez la barre de la machine Smith à une hauteur qui vous permet de vous tenir debout, les pieds à plat sur le sol et les épaules sous la barre.',
    'Positionnez-vous sous la barre, les pieds écartés à la largeur des épaules et les orteils pointés vers l\'avant.',
    'Placez vos mains sur la barre pour la stabilité.',
    'Sollicitez vos mollets et levez lentement vos talons du sol, en soulevant votre corps sur la pointe des pieds.',
    'Marquez une pause en haut, puis abaissez lentement vos talons pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0175 cable kneeling crunch
  ex_cable_crunch: [
    'Fixez une poignée à corde à une poulie haute et agenouillez-vous dos à la machine.',
    'Tenez la poignée corde des deux mains et placez-la derrière votre tête, en gardant vos coudes vers les côtés.',
    'En gardant vos hanches immobiles, fléchissez votre taille et enroulez votre torse vers vos cuisses.',
    'Marquez une pause en bas, puis revenez lentement à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0196 cable pull through (with rope)
  ex_cable_pull_through: [
    'Tenez-vous dos à la machine à câble, les pieds écartés à la largeur des épaules.',
    'Saisissez la corde avec les deux mains et avancez d\'un pas, en créant de la tension dans le câble.',
    'Fléchissez les hanches et abaissez le haut de votre corps jusqu\'à ce qu\'il soit parallèle au sol, en gardant votre dos droit.',
    'Contractez vos fessiers et vos ischio-jambiers pour ramener votre corps vers le haut en position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0243 cable twist
  ex_cable_twist: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules, face à la machine à câble.',
    'Tenez la poignée de câble des deux mains devant votre poitrine, en gardant vos bras légèrement fléchis.',
    'Gainez votre sangle abdominale et tournez votre torse vers la droite, en tirant le câble en travers de votre corps.',
    'Marquez une pause à la fin du mouvement, en ressentant la contraction dans vos abdominaux et vos obliques.',
    'Revenez lentement à la position de départ, en résistant à la traction du câble.',
    'Répétez le mouvement vers le côté gauche.',
    'Continuez à alterner les côtés pour le nombre de répétitions souhaité.',
  ],
  // 0245 cable underhand pulldown
  ex_lat_pulldown_underhand_cable: [
    'Réglez la machine à câble de sorte que la barre de tirage soit à une hauteur au-dessus de votre tête.',
    'Asseyez-vous sur le siège et saisissez la barre de tirage avec une prise en supination, les mains un peu plus écartées que la largeur des épaules.',
    'Gardez le dos droit et penchez-vous légèrement vers l\'arrière.',
    'Tirez la barre vers votre poitrine, en contractant vos omoplates.',
    'Marquez une pause en bas du mouvement, puis relâchez lentement la barre jusqu\'à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0218 cable seated wide-grip row
  ex_seated_wide_grip_row_cable: [
    'Asseyez-vous sur la machine de tirage horizontal, les pieds à plat sur les repose-pieds et les genoux légèrement fléchis.',
    'Saisissez la poignée avec une prise large en pronation, les paumes tournées vers le bas.',
    'Gardez le dos droit et penchez-vous légèrement vers l\'avant à partir des hanches.',
    'Tirez la poignée vers le bas de votre poitrine en contractant vos omoplates l\'une vers l\'autre.',
    'Marquez une pause au sommet de la contraction.',
    'Relâchez lentement la poignée pour revenir à la position de départ, en étendant complètement les bras.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0238 cable straight arm pulldown
  ex_straight_arm_pulldown_cable: [
    'Fixez une barre droite à la poulie haute d\'une machine à câble.',
    'Tenez-vous face à la machine, les pieds écartés à la largeur des épaules.',
    'Saisissez la barre avec une prise en pronation, en gardant vos bras tendus et vos paumes tournées vers le bas.',
    'Contractez vos grands dorsaux et tirez la barre vers le bas jusqu\'à vos cuisses, en gardant les bras tendus pendant tout le mouvement.',
    'Marquez une pause en bas, puis ramenez lentement la barre à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0178 cable lateral raise
  ex_lateral_raise_cable: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules et saisissez les poignées du câble en prise pronation.',
    'Gardez vos bras tendus et votre sangle abdominale gainée.',
    'Levez vos bras sur les côtés jusqu\'à ce qu\'ils soient parallèles au sol.',
    'Marquez une pause en haut, puis abaissez lentement vos bras pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0162 cable front raise
  ex_front_raise_cable: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules et saisissez la poignée du câble en prise pronation.',
    'Gardez le dos droit et votre sangle abdominale gainée.',
    'Levez la poignée du câble devant vous en gardant vos bras tendus et vos paumes tournées vers le bas.',
    'Continuez à soulever jusqu\'à ce que vos bras soient parallèles au sol.',
    'Marquez une pause en haut, puis abaissez lentement la poignée du câble pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0154 cable cross-over revers fly
  ex_reverse_fly_cable: [
    'Fixez une poignée en D à chaque poulie basse du câble et tenez-vous au milieu de la machine à câbles croisés.',
    'Saisissez les poignées avec une prise pronation (paumes tournées vers le bas) et faites un pas en avant, en plaçant vos pieds écartés à la largeur des épaules.',
    'Fléchissez légèrement les genoux et penchez-vous vers l\'avant au niveau de la taille en gardant le dos droit et vos abdominaux gainés.',
    'Les bras tendus sur les côtés et légèrement fléchis aux coudes, expirez et contractez vos omoplates en tirant les câbles vers l\'arrière et vers le haut dans un mouvement d\'oiseau inversé.',
    'Marquez une pause au sommet de la contraction, puis inspirez et revenez lentement à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0246 cable upright row
  ex_upright_row_cable: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules, les genoux légèrement fléchis, et tenez l\'accessoire du câble en prise pronation.',
    'Gardez le dos droit et votre sangle abdominale gainée tout au long de l\'exercice.',
    'Tirez l\'accessoire du câble droit vers le haut en direction de votre menton, en menant avec vos coudes.',
    'Marquez une pause en haut, en rapprochant vos omoplates l\'une de l\'autre.',
    'Abaissez lentement la poignée du câble vers la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0165 cable hammer curl (with rope)
  ex_hammer_curl_cable: [
    'Tenez-vous debout bien droit, les pieds écartés à la largeur des épaules et les genoux légèrement fléchis.',
    'Tenez l\'accessoire corde du câble en prise supination, les paumes tournées l\'une vers l\'autre et les bras complètement étendus.',
    'En gardant le haut des bras immobile, expirez et fléchissez les poids en contractant vos biceps.',
    'Continuez à lever la corde attachée au câble jusqu\'à ce que vos biceps soient complètement contractés et que la corde soit à hauteur d\'épaule.',
    'Maintenez la position contractée pendant une brève pause en contractant vos biceps.',
    'Inspirez et commencez lentement à abaisser la corde du câble jusqu\'à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0194 cable overhead triceps extension (rope attachment)
  ex_triceps_extension_cable: [
    'Fixez une corde à une machine à câble en position haute.',
    'Tenez-vous dos à la machine, les pieds écartés à la largeur des épaules.',
    'Saisissez la corde des deux mains, les paumes tournées l\'une vers l\'autre, et amenez vos mains au-dessus de votre tête.',
    'Gardez le haut des bras près de la tête et les coudes pointés vers l\'avant.',
    'Abaissez lentement la corde derrière votre tête en fléchissant les coudes.',
    'Marquez une pause, puis étendez vos bras vers le haut pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0222 cable side bend
  ex_side_bend_cable: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules et saisissez la poignée du câble d\'une main.',
    'Gardez le dos droit et votre sangle abdominale gainée.',
    'Penchez-vous lentement sur le côté au niveau de la taille, en abaissant la poignée du câble vers votre genou.',
    'Marquez une pause, puis revenez à la position de départ.',
    'Répétez de l\'autre côté.',
    'Alternez les côtés pour le nombre de répétitions souhaité.',
  ],
  // 0549 kettlebell swing
  ex_kettlebell_swing: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules, les orteils légèrement tournés vers l\'extérieur.',
    'Tenez le kettlebell des deux mains devant votre corps, les bras étendus.',
    'Fléchissez légèrement les genoux et basculez au niveau des hanches en poussant vos fesses vers l\'arrière.',
    'Balancez le kettlebell vers l\'arrière entre vos jambes, en gardant les bras tendus et le dos plat.',
    'Poussez vos hanches vers l\'avant et balancez le kettlebell jusqu\'à hauteur d\'épaule, en utilisant l\'élan généré par vos hanches.',
    'Laissez le kettlebell revenir en balancier entre vos jambes et répétez le mouvement pour le nombre de répétitions souhaité.',
  ],
  // 0551 kettlebell turkish get up (squat style)
  ex_kettlebell_turkish_get_up: [
    'Commencez allongé sur le dos, les jambes tendues et le kettlebell tenu dans votre main droite, le bras complètement tendu au-dessus de votre épaule.',
    'Fléchissez votre genou droit et posez votre pied droit à plat sur le sol en gardant votre jambe gauche tendue.',
    'En poussant sur votre pied droit, soulevez vos hanches du sol, en venant dans une position de pont.',
    'Faites glisser votre jambe gauche sous votre corps, en fléchissant le genou gauche et en posant le pied gauche à plat sur le sol.',
    'Faites pivoter votre torse vers la gauche, en amenant votre main gauche au sol pour vous soutenir.',
    'En poussant sur votre pied droit et votre main gauche, soulevez votre torse du sol, en venant dans une position agenouillée.',
    'Depuis la position à genoux, levez-vous en gardant le kettlebell tendu au-dessus de la tête.',
    'Inversez le mouvement pour revenir à la position de départ.',
    'Répétez l\'exercice de l\'autre côté, en commençant avec le kettlebell dans votre main gauche.',
  ],
  // 0534 kettlebell goblet squat
  ex_goblet_squat_kettlebell: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules, en tenant un kettlebell près de votre poitrine à deux mains.',
    'En gardant la poitrine relevée et la sangle abdominale gainée, abaissez votre corps en position de squat en fléchissant les genoux et les hanches.',
    'Continuez à descendre jusqu\'à ce que vos cuisses soient parallèles au sol, ou aussi bas que vous pouvez confortablement aller.',
    'Marquez une pause en bas, puis poussez sur vos talons pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0550 kettlebell thruster
  ex_thruster_kettlebell: [
    'Commencez debout, les pieds écartés à la largeur des épaules, en tenant un kettlebell devant votre poitrine à deux mains, les paumes tournées l\'une vers l\'autre.',
    'Descendez en position de squat en fléchissant vos genoux et en poussant vos hanches vers l\'arrière, en gardant votre poitrine relevée et votre dos droit.',
    'Une fois au bas du squat, poussez explosivement sur vos talons pour vous relever tout en poussant simultanément le kettlebell au-dessus de votre tête.',
    'Verrouillez vos bras en haut du mouvement, en étendant complètement vos coudes.',
    'Abaissez le kettlebell jusqu\'à la position de départ en inversant le mouvement, en fléchissant vos coudes et en ramenant le poids à votre poitrine.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 3124 resistance band seated chest press
  ex_chest_press_band: [
    'Asseyez-vous sur une chaise ou un banc, le dos droit et les pieds à plat sur le sol.',
    'Tenez les poignées de l\'élastique dans chaque main, les paumes tournées vers le bas et les coudes fléchis à un angle de 90 degrés.',
    'Étendez vos bras vers l\'avant, en poussant l\'élastique loin de votre poitrine.',
    'Marquez une pause à la fin du mouvement, puis revenez lentement à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0978 band front raise
  ex_front_raise_band: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules et tenez l\'élastique devant vos cuisses, paumes tournées vers le bas.',
    'Gardez vos bras tendus et levez-les lentement vers l\'avant jusqu\'à ce qu\'ils soient parallèles au sol.',
    'Marquez une pause en haut, puis abaissez lentement vos bras pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 1004 band squat
  ex_squat_band: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules, l\'élastique placé juste au-dessus de vos genoux.',
    'En gardant la poitrine relevée et la sangle abdominale gainée, poussez vos hanches vers l\'arrière et fléchissez vos genoux pour descendre en position de squat.',
    'Assurez-vous que vos genoux sont alignés au-dessus de vos orteils et que votre poids repose sur vos talons.',
    'Marquez une pause en bas, puis poussez sur vos talons pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 1354 medicine ball overhead slam
  ex_ball_slams: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules, en tenant un médecine-ball à deux mains au-dessus de votre tête.',
    'Gainez votre sangle abdominale et gardez votre dos droit.',
    'Fléchissez légèrement les genoux et projetez avec force le médecine-ball au sol devant vous.',
    'En claquant le ballon vers le sol, utilisez tout votre corps pour générer de la puissance, y compris vos épaules et votre sangle abdominale.',
    'Attrapez la balle au rebond et répétez le nombre de répétitions souhaité.',
  ],
  // 0652 pull-up
  ex_pullup: [
    'Suspendez-vous à une barre de traction, les paumes tournées vers l\'extérieur et les bras complètement étendus.',
    'Gainez votre sangle abdominale et resserrez vos omoplates.',
    'Tirez votre corps vers le haut en direction de la barre en fléchissant vos coudes et en amenant votre poitrine vers la barre.',
    'Marquez une pause en haut du mouvement, puis abaissez lentement votre corps jusqu\'à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 1326 chin-up
  ex_chinup: [
    'Suspendez-vous à une barre de traction, les paumes tournées vers vous et les mains écartées à la largeur des épaules.',
    'Gainez votre sangle abdominale et tirez votre corps vers la barre, en menant avec votre poitrine.',
    'Continuez à tirer jusqu\'à ce que votre menton soit au-dessus de la barre.',
    'Marquez une pause en haut, puis abaissez lentement votre corps pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0017 assisted pull-up
  ex_pullup_assisted: [
    'Réglez la machine aux réglages de poids et de hauteur souhaités.',
    'Saisissez les poignées avec une prise en pronation, légèrement plus écartées que la largeur des épaules.',
    'Suspendez-vous, les bras complètement étendus et les pieds décollés du sol.',
    'Sollicitez les muscles de votre dos et tirez votre corps vers les poignées, en gardant vos coudes près de votre corps.',
    'Continuez à tirer jusqu\'à ce que votre menton soit au-dessus des poignées.',
    'Marquez une pause en haut, puis abaissez lentement votre corps pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0572 lever assisted chin-up
  ex_chinup_assisted: [
    'Réglez la machine à levier au niveau de résistance souhaité.',
    'Tenez-vous sur la plateforme pour les pieds et saisissez les poignées en prise pronation, légèrement plus écartées que la largeur des épaules.',
    'Suspendez-vous, les bras complètement étendus, en gardant le corps droit.',
    'Sollicitez les muscles de votre dos et tirez votre corps vers les poignées, en menant avec votre poitrine.',
    'Continuez à tirer jusqu\'à ce que votre menton soit au-dessus des poignées.',
    'Marquez une pause en haut, puis abaissez lentement votre corps pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0019 assisted triceps dip (kneeling)
  ex_dips_assisted: [
    'Réglez la machine au poids et à la hauteur souhaités.',
    'Mettez-vous à genoux sur le coussinet face à la machine, les mains agrippant les poignées.',
    'Abaissez votre corps en fléchissant vos coudes, en gardant votre dos droit et près de la machine.',
    'Marquez une pause en bas, puis poussez-vous vers le haut jusqu\'à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0251 chest dip
  ex_chest_dip: [
    'Positionnez-vous sur des barres parallèles, les bras complètement tendus et le corps droit.',
    'Abaissez votre corps en fléchissant vos coudes jusqu\'à ce que vos épaules soient sous vos coudes.',
    'Repoussez-vous vers le haut jusqu\'à la position de départ en tendant vos bras.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0631 muscle up
  ex_muscle_up: [
    'Commencez suspendu à une barre de traction, les paumes tournées vers l\'extérieur et les bras complètement tendus.',
    'Gainez votre sangle abdominale et tirez votre corps vers la barre, en menant avec votre poitrine.',
    'Une fois en haut du mouvement, changez votre prise pour que vos paumes soient tournées vers vous.',
    'Continuez à vous hisser jusqu\'à ce que votre poitrine soit au-dessus de la barre et que vos bras soient complètement fléchis.',
    'Inversez le mouvement en vous abaissant lentement à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0499 inverted row
  ex_inverted_row_bodyweight: [
    'Installez une barre à hauteur de taille ou utilisez un entraîneur en suspension.',
    'Tenez-vous face à la barre ou au sangle de suspension, les pieds écartés à la largeur des épaules.',
    'Saisissez la barre ou les poignées avec une prise en pronation, un peu plus large que la largeur des épaules.',
    'Penchez-vous en arrière, en gardant le corps droit et les talons au sol.',
    'Tirez votre poitrine vers la barre ou les poignées en contractant vos omoplates l\'une vers l\'autre.',
    'Marquez une pause en haut, puis abaissez-vous lentement pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0471 handstand push-up
  ex_handstand_push_up: [
    'Trouvez un mur et tournez-lui le dos, en vous tenant à quelques pas.',
    'Placez vos mains au sol écartées à la largeur des épaules et lancez vos pieds contre le mur, pour arriver en position d\'équilibre sur les mains.',
    'Pliez vos coudes et abaissez votre tête vers le sol en gardant votre corps aligné.',
    'Poussez à travers vos mains et étendez vos bras pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 3211 kneeling push-up (male)
  ex_pushup_knees: [
    'Commencez à genoux au sol, les mains écartées à la largeur des épaules, les doigts pointés vers l\'avant.',
    'Étendez vos jambes derrière vous, en appui sur la pointe des pieds, de sorte que votre corps forme une ligne droite de la tête aux talons.',
    'Gainez votre sangle abdominale et abaissez votre corps vers le sol en pliant vos coudes, en les gardant près de vos flancs.',
    'Continuez à descendre jusqu\'à ce que votre poitrine soit juste au-dessus du sol, puis repoussez vers le haut jusqu\'à la position de départ en tendant vos bras.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0283 diamond push-up
  ex_pushup_diamond: [
    'Commencez en position de planche haute, les mains rapprochées, formant un losange avec vos pouces et vos index.',
    'Gardez votre corps bien aligné de la tête aux pieds, en gainant votre sangle abdominale et vos fessiers.',
    'Abaissez votre poitrine vers le losange formé par vos mains, en gardant les coudes près de votre corps.',
    'Marquez une pause en bas, puis poussez-vous vers le haut jusqu\'à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 1759 single leg squat (pistol) male
  ex_pistol_squat: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules et les bras tendus devant vous.',
    'Décollez votre pied droit du sol et étendez-le vers l\'avant.',
    'Abaissez lentement votre corps en fléchissant votre genou gauche et en poussant vos hanches vers l\'arrière.',
    'Gardez la poitrine relevée et le dos droit pendant que vous descendez.',
    'Descendez jusqu\'à ce que votre cuisse gauche soit parallèle au sol, ou aussi bas que vous pouvez confortablement aller.',
    'Marquez une pause en bas, puis poussez sur votre talon gauche pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité, puis changez de jambe.',
  ],
  // 0514 jump squat
  ex_jump_squat: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules.',
    'Abaissez votre corps en position de squat en fléchissant vos genoux et en poussant vos hanches vers l\'arrière.',
    'Sautez du sol de manière explosive, en étendant vos hanches, vos genoux et vos chevilles.',
    'En plein saut, ramenez rapidement vos bras vers l\'avant pour l\'équilibre.',
    'Atterrissez en douceur sur la pointe des pieds et enchaînez immédiatement avec la répétition suivante.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 3193 glute-ham raise
  ex_glute_ham_raise: [
    'Réglez la machine à glute-ham raise pour l\'adapter à votre corps.',
    'Positionnez-vous face contre terre sur la machine, les chevilles bien fixées.',
    'Placez vos mains sur votre poitrine ou croisez-les sur votre poitrine.',
    'Contractez vos ischio-jambiers et vos fessiers pour lever le haut du corps vers le plafond.',
    'Continuez à soulever jusqu\'à ce que votre corps forme une ligne droite de votre tête à vos talons.',
    'Marquez une pause en haut, puis abaissez lentement votre corps pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0489 hyperextension
  ex_back_extension: [
    'Réglez le banc à lombaires de sorte que le haut de vos cuisses repose sur le coussin et que vos pieds soient bien fixés.',
    'Croisez vos bras sur votre poitrine ou placez vos mains derrière votre tête.',
    'Abaissez le haut de votre corps vers le sol tout en gardant le dos droit.',
    'Marquez une pause en bas, puis relevez le haut de votre corps jusqu\'à ce qu\'il soit aligné avec vos jambes.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 3013 low glute bridge on floor
  ex_glute_bridge: [
    'Allongez-vous sur le dos, les genoux fléchis et les pieds à plat au sol.',
    'Placez vos bras le long de votre corps, les paumes tournées vers le bas.',
    'Contractez vos fessiers et votre sangle abdominale, puis soulevez vos hanches du sol jusqu\'à ce que votre corps forme une ligne droite de vos genoux à vos épaules.',
    'Marquez une pause en haut, en contractant vos fessiers.',
    'Abaissez lentement vos hanches vers la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 3645 single leg bridge with outstretched leg
  ex_single_leg_bridge: [
    'Allongez-vous sur le dos, les genoux fléchis et les pieds à plat au sol.',
    'Étendez une jambe droit devant vous.',
    'Contractez vos fessiers et soulevez vos hanches du sol, en formant une ligne droite de vos genoux à vos épaules.',
    'Maintenez un moment en haut, puis abaissez lentement vos hanches jusqu\'à la position de départ.',
    'Répétez le nombre de répétitions souhaité, puis changez de jambe.',
  ],
  // 1373 bodyweight standing calf raise
  ex_standing_calf_raise_bodyweight: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules, les orteils pointés vers l\'avant.',
    'Placez vos mains sur un mur ou une surface stable pour l\'équilibre.',
    'Levez lentement les talons du sol, en reportant le poids de votre corps sur la pointe des pieds.',
    'Marquez une pause en haut, puis abaissez lentement vos talons pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0735 sit-up v. 2
  ex_sit_up: [
    'Allongez-vous sur le dos, les genoux fléchis et les pieds à plat au sol.',
    'Placez vos mains derrière votre tête avec vos coudes pointés vers l\'extérieur.',
    'En gainant vos abdominaux, soulevez lentement le haut de votre corps du sol, en vous enroulant vers l\'avant jusqu\'à ce que votre torse forme un angle de 45 degrés.',
    'Marquez une pause en haut, puis abaissez lentement le haut de votre corps pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0277 decline crunch
  ex_decline_crunch: [
    'Allongez-vous sur un banc décliné, les pieds bloqués et les genoux fléchis à un angle de 90 degrés.',
    'Placez vos mains derrière votre tête ou croisées sur votre poitrine.',
    'Gainez vos abdominaux et levez votre haut du corps vers vos genoux, en enroulant votre torse.',
    'Marquez une pause en haut, puis abaissez lentement le haut de votre corps pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0872 reverse crunch
  ex_reverse_crunch: [
    'Allongez-vous sur le dos, les bras tendus le long du corps.',
    'Fléchissez les genoux et décollez les pieds du sol en amenant vos cuisses perpendiculaires au sol.',
    'Contractez vos abdominaux et enroulez vos hanches en les décollant du sol, en ramenant vos genoux vers votre poitrine.',
    'Marquez une pause en haut, puis abaissez lentement vos hanches pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 1495 oblique crunch v. 2
  ex_oblique_crunch: [
    'Allongez-vous sur le dos, les genoux fléchis et les pieds à plat au sol.',
    'Placez vos mains derrière votre tête ou croisez-les sur votre poitrine.',
    'Gainez vos abdominaux et décollez vos omoplates du sol, en faisant pivoter votre torse d\'un côté.',
    'Marquez une pause, puis abaissez vos omoplates jusqu\'à la position de départ.',
    'Répétez de l\'autre côté.',
    'Continuez à alterner les côtés pour le nombre de répétitions souhaité.',
  ],
  // 0687 russian twist
  ex_russian_twist: [
    'Asseyez-vous au sol, les genoux fléchis et les pieds à plat sur le sol.',
    'Penchez-vous légèrement en arrière en gardant le dos droit et la sangle abdominale gainée.',
    'Joignez vos mains devant votre poitrine ou tenez un poids si vous le souhaites.',
    'Décollez vos pieds du sol, en équilibre sur vos ischions.',
    'Faites pivoter votre torse vers la droite, en amenant vos mains ou le poids vers le côté droit de votre corps.',
    'Marquez une pause, puis faites pivoter votre torse vers la gauche, en amenant vos mains ou le poids vers le côté gauche de votre corps.',
    'Continuez à alterner les côtés pour le nombre de répétitions souhaité.',
  ],
  // 0472 hanging leg raise
  ex_hanging_leg_raise: [
    'Suspendez-vous à une barre de traction, les bras complètement étendus et les paumes tournées vers l\'extérieur.',
    'Gainez votre sangle abdominale et levez vos jambes devant vous, en les gardant droites.',
    'Continuez à soulever jusqu\'à ce que vos jambes soient parallèles au sol ou aussi haut que vous pouvez confortablement aller.',
    'Marquez une pause en haut, puis abaissez lentement vos jambes pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0011 assisted hanging knee raise
  ex_hanging_knee_raise: [
    'Suspendez-vous à une barre de traction, les bras complètement étendus et les paumes tournées vers l\'extérieur.',
    'Gainez vos muscles abdominaux et amenez vos genoux vers votre poitrine, en fléchissant les hanches et les genoux.',
    'Marquez une pause en haut du mouvement, en contractant vos abdominaux.',
    'Abaissez lentement vos jambes vers la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 3224 jack jump (male)
  ex_jumping_jack: [
    'Tenez-vous debout, les pieds joints et les bras le long du corps.',
    'Sautez en écartant les pieds et en levant les bras au-dessus de votre tête.',
    'À l\'atterrissage, sautez rapidement pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 2311 walking on stepmill
  ex_stair_climber_cardio: [
    'Réglez le stepmill à un niveau confortable.',
    'Montez sur la machine et posez les mains sur les rampes pour vous soutenir.',
    'Commencez à marcher en posant un pied sur une marche puis l\'autre, en alternant les jambes.',
    'Maintenez une posture bien droite et gainez vos muscles abdominaux.',
    'Continuez à marcher pendant la durée ou la distance souhaitée.',
    'Augmentez progressivement l\'intensité ou la vitesse à mesure que vous vous sentez plus à l\'aise avec l\'exercice.',
    'Pensez à récupérer et à vous étirer après avoir terminé l\'exercice.',
  ],
  // 2142 ski ergometer
  ex_ski_erg_cardio: [
    'Réglez la hauteur du siège et les repose-pieds dans une position confortable.',
    'Saisissez les poignées avec une prise en pronation, les paumes tournées vers le bas.',
    'Redressez-vous bien droit, les pieds à plat sur les repose-pieds.',
    'Étendez les bras droit devant vous, en gardant les coudes légèrement fléchis.',
    'Contractez vos triceps et poussez les poignées vers le bas jusqu\'à vos cuisses.',
    'Marquez une pause en bas, puis revenez lentement à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 3419 l-sit on floor
  ex_l_sit_duration: [
    'Asseyez-vous au sol, les jambes tendues devant vous.',
    'Placez vos mains au sol à côté de vos hanches, les doigts pointés vers l\'avant.',
    'Gainez votre sangle abdominale et levez vos jambes du sol, en les gardant droites.',
    'Essayez d\'amener vos jambes parallèles au sol, en formant un « L » avec votre corps.',
    'Maintenez cette position aussi longtemps que possible.',
    'Abaissez lentement vos jambes vers la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0128 battling ropes
  ex_battle_ropes: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules et les genoux légèrement fléchis.',
    'Tenez une extrémité de la corde dans chaque main, les paumes tournées l\'une vers l\'autre.',
    'Levez vos bras à hauteur des épaules en gardant vos coudes légèrement fléchis.',
    'Commencez à faire des vagues alternées avec les cordes en levant et en abaissant rapidement chaque bras.',
    'Continuez pendant la durée ou le nombre de répétitions souhaité.',
  ],
  // 1409 barbell glute bridge
  ex_glute_bridge_barbell: [
    'Commencez allongé sur le dos sur le sol, les genoux fléchis et les pieds à plat sur le sol.',
    'Placez une barre sur vos hanches, en la tenant fermement des deux mains.',
    'Contractez vos fessiers et vos muscles abdominaux, puis soulevez vos hanches du sol jusqu\'à ce que votre corps forme une ligne droite de vos genoux à vos épaules.',
    'Marquez une pause en haut, en contractant vos fessiers.',
    'Abaissez lentement vos hanches vers la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0078 barbell rear lunge
  ex_reverse_lunge_barbell: [
    'Commencez debout, les pieds écartés à la largeur des épaules et une barre posée sur le haut du dos.',
    'Faites un pas en arrière avec le pied droit, en atterrissant sur la pointe du pied.',
    'Fléchissez les deux genoux pour abaisser votre corps jusqu\'à ce que votre cuisse gauche soit parallèle au sol.',
    'Poussez à travers votre talon gauche pour revenir à la position de départ.',
    'Répétez avec l\'autre jambe.',
  ],
  // 0114 barbell step-up
  ex_step_up_barbell: [
    'Tenez-vous devant un banc ou une marche avec une barre posée sur le haut de votre dos.',
    'Placez un pied sur le banc ou la marche, en veillant à ce que tout votre pied soit en contact avec la surface.',
    'Poussez à travers votre talon et montez sur le banc ou la marche en étendant complètement votre hanche et votre genou.',
    'Marquez une brève pause en haut, puis redescendez jusqu\'à la position de départ.',
    'Répétez avec la jambe opposée.',
    'Continuez à alterner les jambes pour le nombre de répétitions souhaité.',
  ],
  // 0082 barbell reverse wrist curl
  ex_reverse_wrist_curl_barbell: [
    'Asseyez-vous sur un banc, les pieds à plat sur le sol, et tenez une barre avec une prise en pronation, paumes tournées vers le bas.',
    'Posez vos avant-bras sur vos cuisses, en laissant vos poignets dépasser du bord.',
    'Enroulez lentement vos poignets vers le haut, en ramenant la barre vers votre corps.',
    'Marquez une pause en haut, puis abaissez lentement la barre pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0038 barbell drag curl
  ex_drag_curl_barbell: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules et tenez une barre en prise supination, paumes tournées vers le haut.',
    'Laissez la barre pendre à bout de bras devant vos cuisses.',
    'En gardant le haut des bras immobile, fléchissez la barre vers votre poitrine en contractant vos biceps.',
    'Marquez une pause en haut, puis abaissez lentement la barre pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0454 ez barbell spider curl
  ex_spider_curl_barbell: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules et tenez la barre EZ en prise supination, paumes tournées vers le haut.',
    'Posez le haut de vos bras sur un banc à prêcher ou un ballon de stabilité, en laissant vos coudes pendre vers le bas.',
    'En gardant le haut des bras immobile, expirez et fléchissez la barre vers vos épaules.',
    'Marquez une pause en haut, en contractant vos biceps.',
    'Inspirez et abaissez lentement la barre jusqu\'à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0073 barbell pullover
  ex_pullover_barbell: [
    'Allongez-vous à plat sur un banc, la tête à une extrémité et les pieds au sol.',
    'Tenez une barre avec une prise à la largeur des épaules et étendez les bras droit au-dessus de votre poitrine.',
    'En gardant les bras tendus, abaissez la barre derrière votre tête de manière contrôlée jusqu\'à ressentir un étirement dans vos grands dorsaux.',
    'Marquez une pause, puis ramenez la barre à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0088 barbell seated calf raise
  ex_seated_calf_raise_barbell: [
    'Asseyez-vous sur un banc, les pieds à plat sur le sol et une barre posée sur vos cuisses.',
    'Placez l\'avant de vos pieds sur une plateforme surélevée, comme un bloc ou une marche.',
    'Positionnez la barre en travers de vos cuisses et tenez-la fermement avec vos mains.',
    'En gardant le dos droit et votre sangle abdominale gainée, soulevez vos talons du sol en étendant vos chevilles.',
    'Marquez une pause en haut, puis abaissez lentement vos talons pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0028 barbell clean and press
  ex_clean_and_press_barbell: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules et la barre au sol devant vous.',
    'Fléchissez les genoux et basculez au niveau des hanches pour descendre et saisir la barre en prise pronation, les mains légèrement plus écartées que la largeur des épaules.',
    'Poussez sur vos talons et étendez vos hanches et vos genoux pour soulever la barre du sol, en la gardant près de votre corps.',
    'Lorsque la barre atteint vos cuisses, étendez vos hanches de façon explosive, haussez les épaules et tirez la barre vers votre poitrine.',
    'Lorsque la barre atteint la hauteur de la poitrine, glissez-vous rapidement en dessous et réceptionnez-la à hauteur des épaules, les coudes pointés vers l\'avant et les paumes tournées vers le haut.',
    'Depuis la position de réception, développez la barre au-dessus de la tête en tendant vos bras et en poussant la barre droit vers le haut.',
    'Abaissez la barre jusqu\'à la position de départ et répétez pour le nombre de répétitions souhaité.',
  ],
  // 0405 dumbbell seated shoulder press
  ex_seated_overhead_press_dumbbell: [
    'Asseyez-vous sur un banc avec un haltère dans chaque main, posés sur vos cuisses.',
    'Levez les haltères à hauteur des épaules, paumes tournées vers l\'avant.',
    'Poussez les haltères vers le haut jusqu\'à ce que vos bras soient complètement tendus au-dessus de votre tête.',
    'Marquez une pause en haut, puis abaissez lentement les haltères à hauteur des épaules.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 1700 dumbbell push press
  ex_push_press_dumbbell: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules, en tenant un haltère dans chaque main à hauteur d\'épaule.',
    'Fléchissez légèrement les genoux et descendez votre corps, puis étendez vos jambes de façon explosive et poussez les haltères au-dessus de votre tête.',
    'Verrouillez vos bras en haut du mouvement, puis abaissez les haltères à hauteur des épaules.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0381 dumbbell rear lunge
  ex_reverse_lunge_dumbbell: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules, en tenant un haltère dans chaque main.',
    'Faites un pas en arrière avec le pied droit, en abaissant votre corps en position de fente.',
    'Fléchissez votre genou gauche et abaissez votre corps jusqu\'à ce que votre cuisse gauche soit parallèle au sol.',
    'Marquez une pause, puis poussez sur votre talon gauche pour revenir à la position de départ.',
    'Répétez de l\'autre côté en reculant votre pied gauche.',
  ],
  // 0431 dumbbell step-up
  ex_step_up_dumbbell: [
    'Tenez-vous devant un banc ou une marche avec un haltère dans chaque main, les paumes tournées vers votre corps.',
    'Placez votre pied droit sur le banc ou le step, en veillant à ce que tout votre pied soit en contact avec la surface.',
    'Poussez à travers votre talon droit et soulevez votre corps sur le banc ou la marche en tendant votre jambe droite.',
    'Amenez votre pied gauche sur le banc ou la marche en vous redressant complètement.',
    'Redescendez avec le pied gauche, puis avec le pied droit, pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité, puis changez de jambe.',
  ],
  // 1757 dumbbell single leg deadlift
  ex_single_leg_deadlift_dumbbell: [
    'Tenez-vous debout, les pieds écartés à la largeur des hanches, en tenant un haltère dans votre main droite.',
    'Reportez votre poids sur votre jambe gauche et soulevez légèrement votre pied droit du sol.',
    'En gardant le dos droit, basculez vers l\'avant au niveau des hanches et abaissez l\'haltère vers le sol.',
    'En même temps, étendez votre jambe droite tendue derrière vous en gardant une légère flexion dans votre genou gauche.',
    'Abaissez l\'haltère jusqu\'à ce que votre torse et votre jambe droite soient parallèles au sol.',
    'Marquez une pause, puis contractez vos fessiers et vos ischio-jambiers pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité, puis changez de côté.',
  ],
  // 1379 dumbbell seated calf raise
  ex_seated_calf_raise_dumbbell: [
    'Asseyez-vous sur un banc ou une chaise, les pieds à plat sur le sol et un haltère posé sur vos cuisses.',
    'Placez l\'avant de vos pieds sur une surface surélevée comme une marche ou un bloc, avec vos talons dans le vide au bord.',
    'Tenez-vous à l\'haltère pour la stabilité.',
    'Levez vos talons aussi haut que possible en reportant le poids de votre corps sur la plante de vos pieds.',
    'Marquez une pause en haut, puis abaissez lentement vos talons pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0320 dumbbell incline hammer curl
  ex_incline_hammer_curl_dumbbell: [
    'Asseyez-vous sur un banc incliné avec un haltère dans chaque main, paumes tournées vers votre torse et bras entièrement tendus.',
    'Gardez votre dos contre le banc et vos pieds à plat sur le sol.',
    'Tout en gardant le haut de vos bras immobile, expirez et fléchissez les charges en contractant vos biceps.',
    'Continuez à lever les poids jusqu\'à ce que vos biceps soient complètement contractés et que les haltères soient à hauteur d\'épaule.',
    'Maintenez la position contractée pendant une brève pause en contractant vos biceps.',
    'Inspirez et commencez lentement à abaisser les haltères jusqu\'à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0385 dumbbell reverse wrist curl
  ex_reverse_wrist_curl_dumbbell: [
    'Asseyez-vous sur un banc ou une chaise, les pieds à plat sur le sol.',
    'Tenez un haltère dans chaque main avec une prise en pronation, les paumes tournées vers le bas.',
    'Posez vos avant-bras sur vos cuisses, en laissant vos poignets dépasser du bord.',
    'Enroulez lentement vos poignets vers le haut, en ramenant les haltères vers votre corps.',
    'Marquez une pause en haut, puis abaissez lentement les haltères pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 3888 dumbbell one arm snatch
  ex_one_arm_snatch_dumbbell: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules, en tenant un haltère d\'une main en prise pronation.',
    'Fléchissez légèrement les genoux et basculez vers l\'avant au niveau des hanches en gardant le dos droit et la poitrine relevée.',
    'Abaissez l\'haltère vers le sol, en le gardant près de votre corps.',
    'Étendez de manière explosive vos hanches, vos genoux et vos chevilles, en propulsant l\'haltère vers le haut en ligne droite.',
    'Lorsque l\'haltère atteint la hauteur des épaules, faites rapidement pivoter votre main et propulsez-le au-dessus de la tête en étendant complètement votre bras.',
    'Réceptionnez l\'haltère au-dessus de votre tête avec une légère flexion des genoux et des hanches.',
    'Abaissez l\'haltère jusqu\'à la position de départ de manière contrôlée.',
    'Répétez le nombre de répétitions souhaité, puis passez à l\'autre bras.',
  ],
  // 0151 cable bench press
  ex_bench_press_cable: [
    'Réglez la machine à câble à hauteur de la poitrine et attachez les poignées.',
    'Tenez-vous dos à la machine, les pieds écartés à la largeur des épaules.',
    'Saisissez les poignées avec une prise en pronation et avancez pour créer de la tension dans les câbles.',
    'Positionnez vos pieds fermement sur le sol et gainez votre sangle abdominale.',
    'Pliez vos coudes et amenez vos mains à hauteur des épaules en gardant vos coudes à un angle de 90 degrés.',
    'Poussez les poignées vers l\'avant en tendant complètement vos bras devant vous.',
    'Marquez une pause, puis inversez lentement le mouvement en ramenant vos mains à la hauteur des épaules.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0219 cable shoulder press
  ex_overhead_press_cable: [
    'Réglez la machine à câble de sorte que les poignées soient à hauteur des épaules.',
    'Tenez-vous dos à la machine, les pieds écartés à la largeur des épaules.',
    'Saisissez les poignées avec une prise en pronation et amenez-les à hauteur des épaules, les coudes fléchis et pointés vers l\'extérieur.',
    'Poussez les poignées vers le haut jusqu\'à ce que vos bras soient complètement tendus au-dessus de votre tête.',
    'Marquez une pause en haut, puis abaissez lentement les poignées à hauteur des épaules.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 3563 cable one arm pulldown
  ex_lat_pulldown_single_arm_cable: [
    'Fixez une poignée simple à une machine à câble à poulie haute.',
    'Tenez-vous face à la machine, les pieds écartés à la largeur des épaules.',
    'Saisissez la poignée avec une prise en pronation et étendez complètement votre bras.',
    'Gardez le dos droit et votre sangle abdominale gainée.',
    'Tirez la poignée vers le bas le long de votre flanc en gardant votre coude près de votre corps.',
    'Marquez une pause en bas du mouvement, en contractant votre grand dorsal.',
    'Relâchez lentement la poignée pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
    'Changez de côté et répétez l\'exercice avec l\'autre bras.',
  ],
  // 0818 twin handle parallel grip lat pulldown
  ex_lat_pulldown_close_grip_cable: [
    'Réglez la hauteur du siège et placez-vous face à la machine à câble.',
    'Saisissez les poignées avec une prise en pronation, les mains écartées à la largeur des épaules.',
    'Asseyez-vous et placez vos cuisses sous les coussinets, en gardant vos pieds à plat sur le sol.',
    'Penchez-vous légèrement en arrière et gardez la poitrine ouverte, en maintenant une colonne neutre.',
    'Tirez les poignées vers le bas en direction du haut de votre poitrine en contractant vos omoplates l\'une vers l\'autre.',
    'Marquez une pause en bas du mouvement, en ressentant la contraction dans vos grands dorsaux.',
    'Relâchez lentement les poignées et revenez à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0220 cable shrug
  ex_shrug_cable: [
    'Tenez-vous face à la machine à câble, les pieds écartés à la largeur des épaules.',
    'Saisissez les poignées du câble avec une prise en pronation et laissez vos bras pendre devant vous.',
    'En gardant les bras tendus, haussez vos épaules vers vos oreilles.',
    'Maintenez la contraction un moment, puis abaissez lentement vos épaules jusqu\'à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0235 cable standing shoulder external rotation
  ex_external_rotation_cable: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules et les genoux légèrement fléchis.',
    'Tenez la poignée de câble, le bras étendu devant vous, parallèle au sol.',
    'Gardez votre coude légèrement fléchi et vos omoplates tirées vers l\'arrière.',
    'Faites pivoter lentement votre bras vers l\'extérieur, en l\'éloignant de votre corps, tout en gardant votre coude dans la même position.',
    'Marquez une pause à la fin du mouvement, puis revenez lentement à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 1636 cable overhead curl
  ex_overhead_curl_cable: [
    'Fixez une barre droite à une machine à câble à poulie haute.',
    'Tenez-vous face à la machine, les pieds écartés à la largeur des épaules.',
    'Saisissez la barre avec une prise en supination, les mains écartées à la largeur des épaules.',
    'Gardez vos coudes près de vos flancs et le haut de vos bras immobile.',
    'Expirez et abaissez la barre vers votre front, en gardant le haut de vos bras immobile.',
    'Marquez une pause en bas du mouvement, en contractant vos biceps.',
    'Inspirez et ramenez lentement la barre à la position de départ, en tendant complètement les bras.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0195 cable preacher curl
  ex_preacher_curl_cable: [
    'Réglez la machine à câble de sorte que le pupitre à biceps soit à hauteur de la poitrine.',
    'Asseyez-vous sur le banc à biceps, placez le haut de vos bras sur le coussinet et saisissez la poignée du câble en prise supination.',
    'Gardez le dos droit et vos coudes rentrés le long de vos flancs.',
    'Enroulez lentement la poignée du câble vers vos épaules, en contractant vos biceps en haut du mouvement.',
    'Marquez une pause, puis abaissez lentement l\'accessoire du câble jusqu\'à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0581 lever high row
  ex_high_row_machine: [
    'Réglez la hauteur du siège et la plateforme pour pieds dans une position confortable.',
    'Asseyez-vous sur la machine, la poitrine contre le coussinet et les pieds à plat sur la plateforme de pied.',
    'Saisissez les poignées avec une prise en pronation, légèrement plus écartées que la largeur des épaules.',
    'Gardez le dos droit et gainez votre sangle abdominale.',
    'Tirez les poignées vers votre corps en contractant vos omoplates l\'une vers l\'autre.',
    'Marquez une pause au sommet du mouvement, puis relâchez lentement les poignées pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0593 lever reverse hyperextension
  ex_reverse_hyperextension_machine: [
    'Réglez la machine à levier pour l\'adapter à votre corps et fixez vos pieds dans les cale-pieds.',
    'Allongez-vous face vers le bas sur la machine, le haut du corps pendant hors du bord et les hanches reposant sur le coussinet.',
    'Croisez vos bras sur votre poitrine ou placez-les derrière votre tête.',
    'Contractez vos fessiers et vos ischio-jambiers pour lever vos jambes vers le haut jusqu\'à ce qu\'elles soient parallèles au sol.',
    'Marquez une pause en haut, puis abaissez lentement vos jambes pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 1451 lever seated dip
  ex_seated_dip_machine: [
    'Réglez la hauteur du siège de sorte que vos pieds soient à plat sur le sol et que vos genoux forment un angle de 90 degrés.',
    'Saisissez les poignées de la machine à levier, les paumes tournées vers le bas et les bras complètement tendus.',
    'Abaissez lentement votre corps en fléchissant les coudes jusqu\'à ce que le haut de vos bras soit parallèle au sol.',
    'Marquez une pause, puis repoussez-vous vers le haut jusqu\'à la position de départ en tendant vos bras.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0752 smith deadlift
  ex_deadlift_smith: [
    'Réglez la machine Smith avec la barre à hauteur de hanche.',
    'Tenez-vous debout, les pieds écartés à la largeur des épaules, les orteils légèrement tournés vers l\'extérieur.',
    'Fléchissez les hanches et les genoux en gardant votre dos droit et votre poitrine haute, et saisissez la barre en prise pronation légèrement plus large que la largeur des épaules.',
    'Gainez votre sangle abdominale et soulevez la barre en étendant vos hanches et vos genoux, en gardant la barre près de votre corps.',
    'Tenez-vous bien droit, en étendant complètement les hanches et les genoux.',
    'Abaissez la barre en fléchissant les hanches et les genoux, en gardant le contrôle et votre dos droit.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0753 smith decline bench press
  ex_decline_bench_press_smith: [
    'Réglez le banc décliné à l\'angle souhaité.',
    'Allongez-vous sur le banc, les pieds bloqués sous les cale-pieds.',
    'Saisissez la barre avec une prise en pronation un peu plus large que la largeur des épaules.',
    'Sortez la barre du support et abaissez-la lentement vers votre poitrine, en gardant les coudes rentrés.',
    'Marquez une pause en bas, puis poussez la barre vers le haut jusqu\'à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0751 smith close-grip bench press
  ex_close_grip_bench_press_smith: [
    'Réglez la hauteur du siège et installez-vous sur le banc, les pieds à plat sur le sol.',
    'Saisissez la barre avec une prise serrée, un peu plus étroite que la largeur des épaules.',
    'Abaissez la barre vers votre poitrine, en gardant vos coudes près de votre corps.',
    'Marquez une pause en bas, puis poussez la barre vers le haut jusqu\'à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 1359 smith bent over row
  ex_bent_over_row_smith: [
    'Réglez la machine Smith avec la barre à hauteur de hanche.',
    'Tenez-vous face à la barre, les pieds écartés à la largeur des épaules.',
    'Fléchissez légèrement les genoux et basculez vers l\'avant au niveau des hanches en gardant le dos droit.',
    'Saisissez la barre avec une prise en pronation, les mains un peu plus larges que la largeur des épaules.',
    'Tirez la barre vers le bas de votre poitrine, en contractant vos omoplates.',
    'Marquez une pause en haut, puis abaissez lentement la barre pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0775 smith upright row
  ex_upright_row_smith: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules, face à la machine Smith.',
    'Saisissez la barre avec une prise en pronation, les mains un peu plus larges que la largeur des épaules.',
    'Gardez le dos droit et votre sangle abdominale gainée.',
    'Tirez la barre vers le haut en direction de votre menton, en menant avec vos coudes.',
    'Marquez une pause en haut, puis abaissez lentement la barre pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0533 kettlebell front squat
  ex_front_squat_kettlebell: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules, les orteils légèrement tournés vers l\'extérieur.',
    'Tenez le kettlebell des deux mains devant votre poitrine, près de votre corps.',
    'Gainez votre sangle abdominale et gardez votre poitrine relevée pendant que vous abaissez vos hanches vers le bas et l\'arrière, comme si vous vous asseyiez sur une chaise.',
    'Descendez jusqu\'à ce que vos cuisses soient parallèles au sol, ou aussi bas que vous pouvez confortablement aller.',
    'Poussez sur vos talons pour vous relever, en contractant vos fessiers en haut.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0552 kettlebell two arm clean
  ex_clean_kettlebell: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules, en tenant un kettlebell devant vos cuisses à deux mains, paumes tournées vers vous.',
    'Fléchissez légèrement les genoux et basculez au niveau des hanches en abaissant la kettlebell vers le sol.',
    'Étendez de manière explosive vos hanches et vos genoux, en utilisant l\'élan pour tirer la kettlebell vers vos épaules.',
    'Lorsque le kettlebell atteint la hauteur des épaules, faites pivoter vos poignets et réceptionnez le kettlebell en position rack, les coudes rentrés et le kettlebell reposant sur l\'arrière de votre avant-bras.',
    'Abaissez le kettlebell jusqu\'à la position de départ et répétez pour le nombre de répétitions souhaité.',
  ],
  // 0553 kettlebell two arm military press
  ex_military_press_kettlebell: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules, en tenant un kettlebell dans chaque main à hauteur d\'épaule, paumes tournées vers l\'avant.',
    'Gainez votre sangle abdominale et poussez les kettlebells au-dessus de votre tête, en étendant complètement vos bras.',
    'Marquez une pause en haut, puis abaissez lentement les kettlebells pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0541 kettlebell one arm row
  ex_one_arm_row_kettlebell: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules, en tenant un kettlebell d\'une main en prise pronation.',
    'Fléchissez légèrement les genoux et basculez vers l\'avant au niveau des hanches en gardant le dos droit et votre sangle abdominale gainée.',
    'Tirez le kettlebell vers le haut en direction de votre poitrine en gardant votre coude près de votre corps et en contractant vos omoplates l\'une vers l\'autre.',
    'Marquez une pause en haut, puis abaissez lentement le kettlebell pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité, puis changez de côté et recommencez avec l\'autre bras.',
  ],
  // 0542 kettlebell one arm snatch
  ex_one_arm_snatch_kettlebell: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules, en tenant un kettlebell d\'une main entre vos jambes.',
    'Fléchissez légèrement les genoux et basculez au niveau des hanches en abaissant la kettlebell vers le sol.',
    'Étendez de manière explosive vos hanches et vos genoux, en utilisant l\'élan pour balancer la kettlebell vers votre épaule.',
    'Lorsque le kettlebell atteint la hauteur des épaules, faites pivoter votre main et propulsez-le bien droit au-dessus de la tête en étendant complètement votre bras.',
    'Abaissez le kettlebell entre vos jambes et répétez pour le nombre de répétitions souhaité.',
  ],
  // 0548 kettlebell sumo high pull
  ex_sumo_high_pull_kettlebell: [
    'Tenez-vous debout, les pieds plus écartés que la largeur des épaules, les orteils tournés vers l\'extérieur.',
    'Tenez un kettlebell des deux mains devant votre corps, les bras étendus vers le bas.',
    'Fléchissez les genoux et abaissez vos hanches en position accroupie en gardant le dos droit.',
    'Poussez sur vos talons et étendez explosivement vos hanches et vos genoux, en tirant le kettlebell vers votre menton.',
    'En tirant le kettlebell vers le haut, gardez vos coudes hauts et écartés et contractez vos omoplates l\'une vers l\'autre.',
    'Abaissez le kettlebell jusqu\'à la position de départ et répétez pour le nombre de répétitions souhaité.',
  ],
  // 0554 kettlebell windmill
  ex_windmill_kettlebell: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules, en tenant un kettlebell dans votre main droite au-dessus de votre tête.',
    'Faites tourner votre pied gauche vers l\'extérieur d\'environ 45 degrés et gardez votre pied droit pointé vers l\'avant.',
    'Penchez votre torse vers le côté gauche en gardant votre bras droit tendu au-dessus de votre tête et les yeux sur la kettlebell.',
    'Abaissez votre torse aussi bas que possible en gardant votre bras droit tendu et votre bras gauche étendu sur le côté.',
    'Marquez une pause, puis revenez à la position de départ en poussant sur votre pied droit et en gainant vos obliques.',
    'Répétez le nombre de répétitions souhaité, puis changez de côté.',
  ],
  // 0009 assisted chest dip (kneeling)
  ex_chest_dip_assisted: [
    'Réglez la machine à la hauteur souhaitée et calez vos genoux sur le coussin.',
    'Saisissez les poignées avec les paumes tournées vers le bas et les bras complètement étendus.',
    'Abaissez votre corps en fléchissant vos coudes jusqu\'à ce que le haut de vos bras soit parallèle au sol.',
    'Marquez une pause, puis repoussez-vous vers le haut jusqu\'à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0259 close-grip push-up
  ex_close_grip_pushup: [
    'Commencez en position de planche haute, les mains rapprochées, directement sous les épaules.',
    'Gainez votre sangle abdominale et abaissez votre corps vers le sol, en gardant vos coudes près de vos flancs.',
    'Poussez à travers vos paumes pour étendre vos bras et revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 2368 split squats
  ex_split_squat_bodyweight: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules.',
    'Faites un pas en avant avec un pied et placez-le à environ soixante centimètres devant l\'autre pied.',
    'Abaissez votre corps en fléchissant vos genoux et vos hanches, en gardant votre dos droit.',
    'Continuez à descendre jusqu\'à ce que votre cuisse avant soit parallèle au sol et que votre genou arrière soit juste au-dessus du sol.',
    'Marquez une pause, puis poussez sur votre talon avant pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité, puis changez de jambe et recommencez.',
  ],
  // 1460 walking lunge
  ex_walking_lunge_bodyweight: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules.',
    'Faites un pas en avant avec la jambe droite, en abaissant votre corps en position de fente.',
    'Gardez le torse droit et le genou avant aligné avec la cheville.',
    'Poussez sur votre pied droit et amenez votre pied gauche vers l\'avant, en vous plaçant en position de fente avec votre jambe gauche.',
    'Continuez à alterner les jambes et à avancer en maintenant un rythme contrôlé et régulier.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 1489 sissy squat
  ex_sissy_squat: [
    'Tenez-vous debout, les pieds écartés à la largeur des épaules et les orteils légèrement tournés vers l\'extérieur.',
    'Tenez-vous à un objet stable pour l\'équilibre si nécessaire.',
    'Abaissez lentement votre corps en fléchissant les genoux et en vous penchant en arrière, en gardant votre torse droit.',
    'Continuez à descendre jusqu\'à ce que vos cuisses soient parallèles au sol ou aussi loin que vous pouvez confortablement aller.',
    'Marquez une pause, puis poussez sur vos talons pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0262 cross body crunch
  ex_cross_body_crunch: [
    'Allongez-vous sur le dos, les genoux fléchis et les pieds à plat au sol.',
    'Placez vos mains derrière votre tête avec vos coudes pointés vers l\'extérieur.',
    'En gainant vos abdominaux, soulevez le haut de votre corps du sol et tournez pour amener votre coude droit vers votre genou gauche.',
    'Marquez une pause en haut, puis abaissez lentement le haut de votre corps pour revenir à la position de départ.',
    'Répétez de l\'autre côté en amenant votre coude gauche vers votre genou droit.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0507 jackknife sit-up
  ex_jackknife_sit_up: [
    'Allongez-vous sur le dos, les jambes tendues et les bras au-dessus de la tête.',
    'Gainez votre sangle abdominale et levez vos jambes et votre haut du corps simultanément, en tendant vos mains vers vos orteils.',
    'Marquez une pause en haut, puis abaissez lentement vos jambes et le haut de votre corps pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0271 crunch (on stability ball)
  ex_crunch_stability_ball: [
    'Asseyez-vous sur le ballon de stabilité, les pieds à plat sur le sol et les genoux fléchis à un angle de 90 degrés.',
    'Allongez-vous en arrière sur le ballon jusqu\'à ce que le bas de votre dos soit soutenu et que le haut de votre corps soit parallèle au sol.',
    'Placez vos mains derrière votre tête ou croisées sur votre poitrine.',
    'Gainez vos abdominaux et levez votre haut du corps vers vos genoux, en enroulant votre torse vers l\'avant.',
    'Marquez une pause en haut du mouvement, puis abaissez lentement le haut de votre corps pour revenir à la position de départ.',
    'Répétez le nombre de répétitions souhaité.',
  ],
  // 0276 dead bug
  ex_dead_bug: [
    'Allongez-vous sur le dos, les bras tendus vers le plafond.',
    'Fléchissez les genoux et décollez les jambes du sol en créant un angle de 90 degrés au niveau de vos hanches et de vos genoux.',
    'Gainez votre sangle abdominale et le bas de votre dos pour presser le bas de votre dos contre le sol.',
    'Abaissez lentement votre bras droit et votre jambe gauche vers le sol, en les gardant tendus et suspendus juste au-dessus du sol.',
    'Marquez une pause, puis revenez à la position de départ.',
    'Répétez le mouvement avec votre bras gauche et votre jambe droite.',
    'Continuez à alterner les côtés pour le nombre de répétitions souhaité.',
  ],
  // 0459 flutter kicks
  ex_flutter_kicks: [
    'Allongez-vous sur le dos, les jambes tendues et les mains le long du corps.',
    'Gainez votre sangle abdominale et levez vos jambes du sol d\'environ 15 centimètres.',
    'En gardant les jambes tendues, alternez en levant une jambe légèrement plus haut que l\'autre.',
    'Continuez ce mouvement de battement pour le nombre de répétitions souhaité.',
  ],
};
