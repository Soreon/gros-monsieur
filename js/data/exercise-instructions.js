/**
 * exercise-instructions.js — Instructions d'exécution des exercices du catalogue
 *
 * Affichées dans l'onglet « À propos » de la fiche d'un exercice
 * (js/pages/exercice-fiche.js). Rangées par id du catalogue
 * (js/data/exercises-seed.js), en français et en anglais.
 *
 * Elles ne sont PAS recopiées en base : la fiche les lit ici. Corriger un texte
 * ne demande donc ni synchronisation ni changement de version du catalogue, et
 * les fichiers d'export n'en sont pas alourdis.
 *
 * Deux à quatre phrases : la position de départ, le mouvement, le point à
 * surveiller. Un exercice absent de cette table n'affiche pas la rubrique.
 */

const PULL_UP = {
  fr: 'Suspendez-vous à la barre, bras tendus, épaules abaissées. Tirez les coudes vers les hanches jusqu\'à amener le menton au-dessus de la barre, sans élan. Redescendez en contrôlant jusqu\'à l\'extension complète.',
  en: 'Hang from the bar with straight arms and your shoulders pulled down. Drive your elbows towards your hips until your chin clears the bar, without swinging. Lower under control to a full hang.',
};

const PLANK = {
  fr: 'En appui sur les avant-bras et les pointes de pieds, coudes sous les épaules. Gardez le corps aligné de la tête aux talons, abdominaux et fessiers serrés. Arrêtez dès que le bassin s\'affaisse ou remonte.',
  en: 'Rest on your forearms and toes, elbows under your shoulders. Keep a straight line from head to heels with abs and glutes tight. Stop as soon as your hips sag or rise.',
};

const SIDE_PLANK = {
  fr: 'Allongé sur le côté, en appui sur un avant-bras, coude sous l\'épaule, pieds l\'un sur l\'autre. Décollez le bassin pour aligner épaules, hanches et chevilles. Tenez sans laisser la hanche redescendre.',
  en: 'Lie on your side, propped on one forearm with the elbow under the shoulder, feet stacked. Lift your hips until shoulders, hips and ankles are in line. Hold without letting the hip drop.',
};

export const EXERCISE_INSTRUCTIONS = {

  // ─── Jambes ─────────────────────────────────────────────────────────────────

  ex_squat_barbell: {
    fr: 'Barre posée sur le haut du dos, pieds à la largeur des épaules, pointes légèrement ouvertes. Descendez en poussant les hanches en arrière et les genoux dans l\'axe des pieds, jusqu\'à ce que les cuisses passent sous l\'horizontale. Remontez en poussant le sol, dos gainé et talons au sol.',
    en: 'Rest the bar on your upper back, feet shoulder-width apart, toes slightly out. Sit back and down with your knees tracking over your feet until your thighs pass parallel. Drive the floor away to stand, back braced and heels down.',
  },
  ex_front_squat_barbell: {
    fr: 'Barre posée sur l\'avant des épaules, coudes hauts. Descendez le buste le plus droit possible, genoux dans l\'axe des pieds. Remontez en gardant les coudes levés : s\'ils tombent, la barre roule vers l\'avant.',
    en: 'Rack the bar on the front of your shoulders with your elbows high. Squat down keeping your torso as upright as possible, knees over your feet. Stand up with your elbows still up: if they drop, the bar rolls forward.',
  },
  ex_squat_bodyweight: {
    fr: 'Pieds à la largeur des épaules, bras tendus devant vous pour l\'équilibre. Descendez en poussant les hanches en arrière, talons au sol, jusqu\'à ce que les cuisses soient au moins à l\'horizontale. Remontez sans verrouiller brutalement les genoux.',
    en: 'Stand with feet shoulder-width apart, arms out in front for balance. Sit back and down with your heels on the floor until your thighs are at least parallel. Stand up without snapping your knees straight.',
  },
  ex_goblet_squat_dumbbell: {
    fr: 'Tenez un haltère contre la poitrine, à deux mains, coudes vers le bas. Descendez entre vos genoux en gardant le buste droit. Remontez en poussant sur les talons.',
    en: 'Hold one dumbbell against your chest with both hands, elbows pointing down. Squat between your knees with your chest up. Push through your heels to stand.',
  },
  ex_deadlift_barbell: {
    fr: 'Barre au-dessus du milieu des pieds, mains juste à l\'extérieur des jambes, dos plat et épaules au-dessus de la barre. Poussez le sol et redressez-vous en gardant la barre contre les jambes, jusqu\'à l\'extension complète des hanches. Reposez la barre en contrôlant, sans arrondir le bas du dos.',
    en: 'Set the bar over your mid-foot, hands just outside your legs, back flat and shoulders over the bar. Push the floor away and stand up, keeping the bar against your legs, until your hips are fully extended. Lower it under control without rounding your lower back.',
  },
  ex_sumo_deadlift_barbell: {
    fr: 'Pieds très écartés, pointes ouvertes, mains à l\'intérieur des genoux. Buste redressé, dos plat, poussez les genoux vers l\'extérieur et tirez la barre le long des jambes jusqu\'à l\'extension des hanches. Reposez en contrôlant.',
    en: 'Take a wide stance with toes out and grip the bar inside your knees. With your chest up and back flat, push your knees out and pull the bar up along your legs to full hip extension. Lower under control.',
  },
  ex_romanian_deadlift_barbell: {
    fr: 'Debout, barre contre les cuisses, genoux légèrement fléchis. Reculez les hanches en gardant le dos plat et la barre contre les jambes, jusqu\'à sentir l\'étirement des ischio-jambiers. Remontez en ramenant les hanches vers l\'avant.',
    en: 'Stand with the bar against your thighs and a slight bend in your knees. Push your hips back with a flat back and the bar close to your legs until you feel your hamstrings stretch. Bring your hips forward to stand.',
  },
  ex_romanian_deadlift_dumbbell: {
    fr: 'Debout, un haltère dans chaque main devant les cuisses, genoux légèrement fléchis. Reculez les hanches, dos plat, en laissant les haltères glisser le long des jambes. Remontez en contractant les fessiers.',
    en: 'Stand holding a dumbbell in each hand in front of your thighs, knees slightly bent. Hinge at the hips with a flat back, letting the dumbbells travel down your legs. Squeeze your glutes to stand.',
  },
  ex_good_morning_barbell: {
    fr: 'Barre sur le haut du dos, genoux légèrement fléchis. Penchez le buste en reculant les hanches, dos plat, jusqu\'à ce qu\'il soit presque parallèle au sol. Revenez en poussant les hanches vers l\'avant ; restez léger.',
    en: 'With the bar on your upper back and knees slightly bent, hinge forward by pushing your hips back, back flat, until your torso is nearly parallel to the floor. Drive your hips forward to return; keep the load light.',
  },
  ex_hip_thrust_barbell: {
    fr: 'Haut du dos calé contre un banc, barre sur le pli des hanches, pieds à plat. Montez le bassin jusqu\'à aligner épaules, hanches et genoux en serrant les fessiers. Redescendez sans poser les fesses au sol.',
    en: 'Brace your upper back against a bench with the bar across your hip crease and feet flat. Lift your hips until shoulders, hips and knees line up, squeezing your glutes. Lower without resting on the floor.',
  },
  ex_lunges_dumbbell: {
    fr: 'Debout, un haltère dans chaque main. Faites un grand pas en avant et descendez jusqu\'à ce que le genou arrière frôle le sol, buste droit. Repoussez sur la jambe avant pour revenir, puis changez de côté.',
    en: 'Stand holding a dumbbell in each hand. Take a long step forward and lower until your back knee almost touches the floor, torso upright. Push off the front leg to return, then switch sides.',
  },
  ex_lunges_bodyweight: {
    fr: 'Debout, mains sur les hanches. Faites un grand pas en avant et descendez jusqu\'à ce que le genou arrière frôle le sol, buste droit. Repoussez sur la jambe avant pour revenir, puis changez de côté.',
    en: 'Stand with your hands on your hips. Take a long step forward and lower until your back knee almost touches the floor, torso upright. Push off the front leg to return, then switch sides.',
  },
  ex_bulgarian_split_squat_dumbbell: {
    fr: 'Pied arrière posé sur un banc, pied avant assez loin devant. Descendez à la verticale jusqu\'à ce que la cuisse avant soit horizontale, genou dans l\'axe du pied. Remontez en poussant sur le talon avant.',
    en: 'Rest your back foot on a bench with your front foot well ahead. Lower straight down until your front thigh is parallel, knee tracking over the foot. Push through the front heel to rise.',
  },
  ex_leg_press_machine: {
    fr: 'Dos et bassin plaqués contre le dossier, pieds à la largeur des épaules sur le plateau. Fléchissez les genoux vers la poitrine sans décoller le bassin. Repoussez sans verrouiller les genoux en fin de mouvement.',
    en: 'Keep your back and hips pressed into the pad, feet shoulder-width apart on the platform. Bend your knees towards your chest without letting your hips lift. Press back up without locking your knees.',
  },
  ex_leg_extension_machine: {
    fr: 'Assis, genoux dans l\'axe de la machine, boudin sur le bas des tibias. Tendez les jambes jusqu\'à l\'extension, marquez un temps, puis redescendez lentement.',
    en: 'Sit with your knees in line with the machine\'s pivot and the pad on your lower shins. Straighten your legs fully, pause, then lower slowly.',
  },
  ex_leg_curl_machine: {
    fr: 'Allongé sur le ventre, boudin au-dessus des talons, genoux juste hors du banc. Ramenez les talons vers les fesses sans décoller les hanches. Redescendez lentement.',
    en: 'Lie face down with the pad just above your heels and your knees off the edge of the bench. Curl your heels towards your glutes without lifting your hips. Lower slowly.',
  },
  ex_standing_calf_raise_machine: {
    fr: 'Avant des pieds sur la marche, épaules sous les boudins, jambes presque tendues. Montez le plus haut possible sur la pointe des pieds, marquez un temps. Redescendez les talons sous le niveau de la marche.',
    en: 'Stand with the balls of your feet on the step, shoulders under the pads, legs almost straight. Rise as high as you can onto your toes and pause. Lower your heels below the step.',
  },

  // ─── Pectoraux ──────────────────────────────────────────────────────────────

  ex_bench_press_barbell: {
    fr: 'Allongé sur le banc, yeux sous la barre, omoplates serrées et pieds au sol. Descendez la barre jusqu\'au milieu de la poitrine, coudes à environ 45° du buste. Repoussez jusqu\'à l\'extension des bras, sans décoller les fesses du banc.',
    en: 'Lie on the bench with your eyes under the bar, shoulder blades squeezed together and feet on the floor. Lower the bar to mid-chest with your elbows about 45° from your torso. Press to straight arms without lifting your hips off the bench.',
  },
  ex_incline_bench_press_barbell: {
    fr: 'Banc incliné à 30–45°, omoplates serrées. Descendez la barre vers le haut de la poitrine, puis repoussez à la verticale. Une inclinaison plus forte reporte l\'effort sur les épaules.',
    en: 'Set the bench to 30–45° and squeeze your shoulder blades together. Lower the bar to your upper chest, then press straight up. A steeper incline shifts the work to your shoulders.',
  },
  ex_decline_bench_press_barbell: {
    fr: 'Banc décliné, jambes calées. Descendez la barre vers le bas de la poitrine, coudes à environ 45° du buste, puis repoussez jusqu\'à l\'extension. Faites-vous assister pour sortir et reposer la barre.',
    en: 'On a decline bench with your legs secured, lower the bar to your lower chest, elbows about 45° from your torso, then press to lockout. Use a spotter to unrack and rack the bar.',
  },
  ex_close_grip_bench_press_barbell: {
    fr: 'Comme un développé couché, mains à la largeur des épaules. Descendez la barre vers le bas de la poitrine en gardant les coudes près du corps. Repoussez en tendant les bras : l\'effort porte sur les triceps.',
    en: 'Set up as for a bench press with your hands shoulder-width apart. Lower the bar to your lower chest, keeping your elbows close to your body. Press by straightening your arms: the triceps do most of the work.',
  },
  ex_dumbbell_press: {
    fr: 'Allongé sur un banc plat, un haltère dans chaque main au-dessus de la poitrine, omoplates serrées. Descendez les haltères de chaque côté de la poitrine, coudes à 45° du buste. Repoussez en les rapprochant, sans les entrechoquer.',
    en: 'Lie on a flat bench holding a dumbbell in each hand above your chest, shoulder blades squeezed. Lower the dumbbells to the sides of your chest with elbows at 45°. Press up, bringing them together without clashing.',
  },
  ex_incline_dumbbell_press: {
    fr: 'Banc incliné à 30–45°, un haltère dans chaque main à hauteur d\'épaules. Poussez à la verticale jusqu\'à l\'extension des bras. Redescendez jusqu\'à sentir l\'étirement du haut des pectoraux.',
    en: 'On a bench set to 30–45°, hold a dumbbell in each hand at shoulder height. Press straight up to full extension. Lower until you feel a stretch in your upper chest.',
  },
  ex_dumbbell_fly: {
    fr: 'Allongé sur un banc, haltères au-dessus de la poitrine, coudes légèrement fléchis. Écartez les bras en arc de cercle jusqu\'à sentir l\'étirement des pectoraux. Refermez en gardant le même angle aux coudes.',
    en: 'Lie on a bench with the dumbbells above your chest and a slight bend in your elbows. Open your arms in a wide arc until you feel your chest stretch. Close them again keeping the same elbow angle.',
  },
  ex_chest_fly_dumbbell: {
    fr: 'Allongé sur un banc, haltères au-dessus de la poitrine, coudes légèrement fléchis. Écartez les bras en arc de cercle jusqu\'à sentir l\'étirement des pectoraux. Refermez en gardant le même angle aux coudes.',
    en: 'Lie on a bench with the dumbbells above your chest and a slight bend in your elbows. Open your arms in a wide arc until you feel your chest stretch. Close them again keeping the same elbow angle.',
  },
  ex_chest_press_machine: {
    fr: 'Réglez le siège pour que les poignées soient à hauteur de poitrine, dos contre le dossier. Poussez jusqu\'à l\'extension des bras sans décoller les épaules. Revenez lentement.',
    en: 'Adjust the seat so the handles are at chest height and keep your back against the pad. Press to full extension without letting your shoulders roll forward. Return slowly.',
  },
  ex_pec_deck_machine: {
    fr: 'Assis, dos contre le dossier, avant-bras ou mains sur les appuis à hauteur de poitrine. Rapprochez les bras devant vous en serrant les pectoraux. Revenez jusqu\'à un étirement confortable.',
    en: 'Sit with your back against the pad and your forearms or hands on the handles at chest height. Bring your arms together in front of you, squeezing your chest. Return to a comfortable stretch.',
  },
  ex_cable_fly_machine: {
    fr: 'Debout entre les deux poulies hautes, un pied devant, buste légèrement penché. Ramenez les poignées devant vous en arc de cercle, coudes légèrement fléchis. Revenez en contrôlant l\'étirement.',
    en: 'Stand between two high pulleys with one foot forward and a slight forward lean. Bring the handles together in front of you in an arc, elbows slightly bent. Return under control.',
  },
  ex_pushup: {
    fr: 'Mains au sol un peu plus larges que les épaules, corps aligné de la tête aux talons. Descendez la poitrine jusqu\'à frôler le sol, coudes à 45° du buste. Repoussez sans creuser le bas du dos.',
    en: 'Place your hands slightly wider than your shoulders, body in a straight line from head to heels. Lower your chest until it almost touches the floor, elbows at 45°. Push back up without letting your lower back sag.',
  },
  ex_dips: {
    fr: 'En appui bras tendus sur les barres parallèles. Descendez en fléchissant les coudes jusqu\'à ce que les bras soient à l\'horizontale, épaules basses. Remontez jusqu\'à l\'extension ; buste droit pour les triceps, penché pour les pectoraux.',
    en: 'Support yourself on the parallel bars with straight arms. Lower by bending your elbows until your upper arms are parallel to the floor, shoulders down. Press back to lockout; stay upright for triceps, lean forward for chest.',
  },

  // ─── Épaules ────────────────────────────────────────────────────────────────

  ex_military_press_barbell: {
    fr: 'Debout, barre sur le haut de la poitrine, mains un peu plus larges que les épaules, abdominaux et fessiers serrés. Poussez la barre à la verticale en reculant légèrement la tête, jusqu\'à l\'extension des bras. Redescendez en contrôlant, sans cambrer.',
    en: 'Stand with the bar on your upper chest, hands slightly wider than your shoulders, abs and glutes tight. Press the bar straight up, moving your head back slightly, to full lockout. Lower under control without arching your back.',
  },
  ex_overhead_press_barbell: {
    fr: 'Debout, barre sur le haut de la poitrine, mains un peu plus larges que les épaules, abdominaux et fessiers serrés. Poussez la barre à la verticale jusqu\'à l\'extension des bras, tête passée sous la barre. Redescendez en contrôlant, sans cambrer.',
    en: 'Stand with the bar on your upper chest, hands slightly wider than your shoulders, abs and glutes tight. Press the bar straight up to lockout, bringing your head through. Lower under control without arching your back.',
  },
  ex_push_press_barbell: {
    fr: 'Barre sur le haut de la poitrine. Fléchissez légèrement les genoux puis tendez-les d\'un coup pour lancer la barre, et finissez le mouvement avec les bras. Redescendez la barre sur la poitrine en amortissant.',
    en: 'Hold the bar on your upper chest. Dip your knees slightly, then drive up hard to launch the bar and finish the press with your arms. Lower the bar back to your chest, absorbing it with your legs.',
  },
  ex_shoulder_press_dumbbell: {
    fr: 'Assis ou debout, un haltère dans chaque main à hauteur d\'épaules, paumes vers l\'avant. Poussez à la verticale jusqu\'à l\'extension des bras. Redescendez jusqu\'à hauteur des oreilles.',
    en: 'Sitting or standing, hold a dumbbell in each hand at shoulder height, palms forward. Press straight up to full extension. Lower to ear level.',
  },
  ex_arnold_press_dumbbell: {
    fr: 'Assis, haltères devant les épaules, paumes vers vous. Poussez vers le haut en tournant les poignets pour finir paumes vers l\'avant. Redescendez en faisant la rotation inverse.',
    en: 'Sit holding the dumbbells in front of your shoulders, palms facing you. Press up while rotating your wrists to finish with palms forward. Reverse the rotation as you lower.',
  },
  ex_lateral_raise_dumbbell: {
    fr: 'Debout, un haltère dans chaque main le long du corps, coudes légèrement fléchis. Montez les bras sur les côtés jusqu\'à l\'horizontale, coudes au-dessus des poignets. Redescendez lentement, sans élan du buste.',
    en: 'Stand with a dumbbell in each hand at your sides, elbows slightly bent. Raise your arms out to the sides to shoulder height, elbows above wrists. Lower slowly without swinging your torso.',
  },
  ex_front_raise_dumbbell: {
    fr: 'Debout, haltères devant les cuisses. Montez un bras ou les deux devant vous jusqu\'à l\'horizontale, coude presque tendu. Redescendez lentement.',
    en: 'Stand with the dumbbells in front of your thighs. Raise one or both arms in front of you to shoulder height with an almost straight elbow. Lower slowly.',
  },
  ex_upright_row_barbell: {
    fr: 'Debout, barre devant les cuisses, mains à la largeur des épaules. Tirez la barre le long du corps en montant les coudes, jusqu\'à hauteur de poitrine. Ne montez pas les coudes plus haut que les épaules.',
    en: 'Stand with the bar in front of your thighs, hands shoulder-width apart. Pull the bar up along your body, leading with your elbows, to chest height. Do not raise your elbows above shoulder level.',
  },
  ex_face_pull_machine: {
    fr: 'Poulie haute avec une corde, prise paumes face à face. Tirez la corde vers le visage en écartant les mains et en montant les coudes. Serrez les omoplates, puis revenez lentement.',
    en: 'Set a rope on a high pulley and hold it with palms facing each other. Pull the rope towards your face, spreading your hands and lifting your elbows. Squeeze your shoulder blades, then return slowly.',
  },
  ex_shrug_barbell: {
    fr: 'Debout, barre devant les cuisses, bras tendus. Haussez les épaules vers les oreilles sans plier les coudes, marquez un temps. Redescendez lentement, sans rouler les épaules.',
    en: 'Stand with the bar in front of your thighs, arms straight. Shrug your shoulders towards your ears without bending your elbows and pause. Lower slowly without rolling your shoulders.',
  },

  // ─── Dos ────────────────────────────────────────────────────────────────────

  ex_bent_over_row_barbell: {
    fr: 'Buste penché à environ 45°, dos plat, genoux fléchis, barre bras tendus. Tirez la barre vers le bas du ventre en serrant les omoplates. Redescendez sans relever le buste.',
    en: 'Lean forward to about 45° with a flat back and bent knees, the bar hanging at arm\'s length. Pull the bar to your lower stomach, squeezing your shoulder blades. Lower without raising your torso.',
  },
  ex_pendlay_row_barbell: {
    fr: 'Buste parallèle au sol, dos plat, barre posée au sol. Tirez la barre d\'un coup sec jusqu\'au bas de la poitrine, puis reposez-la au sol entre chaque répétition.',
    en: 'With your torso parallel to the floor and your back flat, start with the bar on the floor. Pull it explosively to your lower chest, then return it to the floor between reps.',
  },
  ex_dumbbell_row: {
    fr: 'Une main et un genou sur un banc, dos plat, haltère dans l\'autre main bras tendu. Tirez l\'haltère vers la hanche, coude près du corps. Redescendez jusqu\'à l\'étirement, sans tourner le buste.',
    en: 'Place one hand and one knee on a bench with your back flat, the dumbbell hanging from the other hand. Pull it towards your hip with your elbow close to your body. Lower to a full stretch without twisting your torso.',
  },
  ex_bent_over_row_dumbbell: {
    fr: 'Buste penché à environ 45°, dos plat, un haltère dans chaque main. Tirez les haltères vers les hanches en serrant les omoplates. Redescendez sans relever le buste.',
    en: 'Lean forward to about 45° with a flat back, a dumbbell in each hand. Pull the dumbbells towards your hips, squeezing your shoulder blades. Lower without raising your torso.',
  },
  ex_lat_pulldown_machine: {
    fr: 'Assis, cuisses calées, prise un peu plus large que les épaules. Tirez la barre vers le haut de la poitrine en abaissant les épaules et en ramenant les coudes vers le bas. Remontez lentement, bras tendus.',
    en: 'Sit with your thighs secured and take a grip slightly wider than your shoulders. Pull the bar to your upper chest, drawing your shoulders down and your elbows towards the floor. Return slowly to straight arms.',
  },
  ex_seated_row_machine: {
    fr: 'Assis, poitrine contre l\'appui, bras tendus. Tirez les poignées vers le ventre en serrant les omoplates, coudes près du corps. Revenez lentement sans arrondir le dos.',
    en: 'Sit with your chest against the pad and your arms straight. Pull the handles towards your stomach, squeezing your shoulder blades, elbows close. Return slowly without rounding your back.',
  },
  ex_cable_row_machine: {
    fr: 'Assis face à la poulie basse, pieds calés, genoux légèrement fléchis, dos droit. Tirez la poignée vers le ventre en serrant les omoplates. Revenez bras tendus sans vous pencher en avant.',
    en: 'Sit facing the low pulley with your feet braced, knees slightly bent and back straight. Pull the handle to your stomach, squeezing your shoulder blades. Return to straight arms without leaning forward.',
  },
  ex_pullup: PULL_UP,
  ex_pullup_wide: PULL_UP,
  ex_pullup_narrow: PULL_UP,
  ex_pullup_neutral: PULL_UP,
  ex_chinup: {
    fr: 'Suspendez-vous à la barre, paumes vers vous, mains à la largeur des épaules. Tirez jusqu\'à amener le menton au-dessus de la barre, sans élan. Redescendez en contrôlant jusqu\'à l\'extension complète.',
    en: 'Hang from the bar with your palms facing you, hands shoulder-width apart. Pull until your chin clears the bar, without swinging. Lower under control to a full hang.',
  },

  // ─── Bras ───────────────────────────────────────────────────────────────────

  ex_bicep_curl_barbell: {
    fr: 'Debout, barre devant les cuisses, paumes vers l\'avant, coudes contre le corps. Fléchissez les avant-bras jusqu\'aux épaules sans avancer les coudes. Redescendez lentement, sans balancer le buste.',
    en: 'Stand with the bar in front of your thighs, palms forward, elbows at your sides. Curl the bar to your shoulders without letting your elbows drift forward. Lower slowly without swinging your torso.',
  },
  ex_ez_curl_barbell: {
    fr: 'Debout, barre EZ tenue sur ses parties inclinées, coudes contre le corps. Fléchissez les avant-bras jusqu\'aux épaules, puis redescendez lentement. La prise inclinée soulage les poignets.',
    en: 'Stand holding the EZ bar on its angled sections, elbows at your sides. Curl the bar to your shoulders, then lower slowly. The angled grip is easier on the wrists.',
  },
  ex_bicep_curl_dumbbell: {
    fr: 'Debout ou assis, un haltère dans chaque main, paumes vers l\'avant. Fléchissez les avant-bras jusqu\'aux épaules, coudes immobiles. Redescendez lentement jusqu\'à l\'extension.',
    en: 'Standing or sitting, hold a dumbbell in each hand, palms forward. Curl them to your shoulders with your elbows still. Lower slowly to full extension.',
  },
  ex_hammer_curl_dumbbell: {
    fr: 'Un haltère dans chaque main, paumes face à face. Fléchissez les avant-bras en gardant cette prise neutre et les coudes contre le corps. Redescendez lentement.',
    en: 'Hold a dumbbell in each hand with palms facing each other. Curl while keeping this neutral grip and your elbows at your sides. Lower slowly.',
  },
  ex_skullcrusher_barbell: {
    fr: 'Allongé sur un banc, barre au-dessus de la poitrine, bras tendus. Fléchissez les coudes pour descendre la barre vers le front, bras immobiles. Tendez les bras pour revenir.',
    en: 'Lie on a bench with the bar above your chest, arms straight. Bend your elbows to lower the bar towards your forehead, upper arms still. Straighten your arms to return.',
  },
  ex_tricep_overhead_extension_dumbbell: {
    fr: 'Assis ou debout, un haltère tenu à deux mains au-dessus de la tête. Descendez-le derrière la nuque en fléchissant les coudes, qui restent près de la tête. Tendez les bras pour remonter.',
    en: 'Sitting or standing, hold one dumbbell overhead with both hands. Lower it behind your neck by bending your elbows, keeping them close to your head. Straighten your arms to return.',
  },
  ex_tricep_pushdown_machine: {
    fr: 'Face à la poulie haute, coudes contre le corps. Poussez la barre vers le bas jusqu\'à l\'extension des bras, sans bouger les coudes. Remontez jusqu\'à ce que les avant-bras dépassent l\'horizontale.',
    en: 'Face the high pulley with your elbows at your sides. Push the bar down until your arms are straight, without moving your elbows. Let it rise until your forearms pass parallel.',
  },
  ex_tricep_rope_pushdown_machine: {
    fr: 'Face à la poulie haute équipée d\'une corde, coudes contre le corps. Poussez vers le bas et écartez les mains en fin de mouvement. Remontez lentement sans décoller les coudes.',
    en: 'Face a high pulley fitted with a rope, elbows at your sides. Push down and spread your hands apart at the bottom. Return slowly without letting your elbows move.',
  },
  ex_cable_curl_machine: {
    fr: 'Face à la poulie basse, coudes contre le corps, paumes vers le haut. Fléchissez les avant-bras jusqu\'aux épaules. Redescendez lentement en gardant la tension.',
    en: 'Face the low pulley with your elbows at your sides and palms up. Curl the handle to your shoulders. Lower slowly, keeping tension on the cable.',
  },

  // ─── Abdos / gainage ────────────────────────────────────────────────────────

  ex_plank_bodyweight: PLANK,
  ex_plank_duration: PLANK,
  ex_side_plank_bodyweight: SIDE_PLANK,
  ex_side_plank_left_duration: SIDE_PLANK,
  ex_side_plank_right_duration: SIDE_PLANK,
  ex_crunch: {
    fr: 'Allongé sur le dos, genoux fléchis, mains aux tempes. Enroulez le buste pour décoller les omoplates du sol, sans tirer sur la nuque. Redescendez sans reposer complètement la tête.',
    en: 'Lie on your back with knees bent and hands at your temples. Curl your torso to lift your shoulder blades off the floor, without pulling on your neck. Lower without fully resting your head.',
  },
  ex_leg_raise: {
    fr: 'Allongé sur le dos, jambes tendues, mains sous les fesses. Montez les jambes à la verticale, puis redescendez-les lentement sans toucher le sol. Gardez le bas du dos plaqué au sol.',
    en: 'Lie on your back with straight legs and your hands under your glutes. Raise your legs to vertical, then lower them slowly without touching the floor. Keep your lower back pressed down.',
  },
  ex_hanging_leg_raise: {
    fr: 'Suspendu à une barre, bras tendus. Montez les jambes tendues jusqu\'à l\'horizontale en basculant le bassin, sans balancer. Redescendez lentement.',
    en: 'Hang from a bar with straight arms. Raise your straight legs to horizontal by tilting your pelvis, without swinging. Lower slowly.',
  },
  ex_ab_wheel: {
    fr: 'À genoux, mains sur la roulette, bras tendus. Roulez vers l\'avant en gardant le dos plat et les abdominaux serrés, aussi loin que vous pouvez sans creuser. Revenez en tirant avec les abdominaux.',
    en: 'Kneel with your hands on the wheel and arms straight. Roll forward with a flat back and tight abs, as far as you can without arching. Pull back using your abs.',
  },
  ex_russian_twist: {
    fr: 'Assis, buste incliné en arrière, genoux fléchis, pieds décollés si possible. Tournez les épaules d\'un côté puis de l\'autre, en amenant les mains près du sol. Gardez le dos droit.',
    en: 'Sit leaning back with your knees bent, feet off the floor if you can. Rotate your shoulders from side to side, bringing your hands near the floor. Keep your back straight.',
  },

  // ─── Corps entier ───────────────────────────────────────────────────────────

  ex_kettlebell_swing: {
    fr: 'Pieds un peu plus larges que les épaules, kettlebell tenue à deux mains. Reculez les hanches pour la passer entre les jambes, dos plat, puis projetez les hanches vers l\'avant pour la lancer à hauteur de poitrine. Les bras ne tirent pas : ils accompagnent.',
    en: 'Stand with feet slightly wider than your shoulders, holding the kettlebell with both hands. Hinge back to swing it between your legs with a flat back, then snap your hips forward to send it to chest height. Your arms guide the bell; they do not lift it.',
  },
  ex_burpees: {
    fr: 'Debout, posez les mains au sol et lancez les pieds en arrière pour arriver en position de pompe. Ramenez les pieds vers les mains, puis sautez bras en l\'air. Enchaînez sans pause.',
    en: 'From standing, place your hands on the floor and kick your feet back into a push-up position. Jump your feet back to your hands, then leap up with arms overhead. Repeat without pausing.',
  },
};

/**
 * Instructions d'un exercice dans la langue demandée.
 * @param {string} exerciseId
 * @param {string} [locale='fr'] - 'fr' ou 'en' (ou une étiquette comme 'en-US')
 * @returns {string} '' si l'exercice n'a pas d'instructions
 */
export function getExerciseInstructions(exerciseId, locale = 'fr') {
  const entry = EXERCISE_INSTRUCTIONS[exerciseId];
  if (!entry) return '';
  const lang = String(locale).toLowerCase().startsWith('en') ? 'en' : 'fr';
  return entry[lang] || entry.fr || '';
}
