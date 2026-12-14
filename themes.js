// Word lists by theme. Medium to hard English for a classroom.
// A 4-team game uses 36 words; the host screen avoids repeating words until a list runs out.
const list = s => s.split(',').map(w => w.trim()).filter(Boolean);

export const THEMES = [
  {
    id: 'marketing', name: 'Marketing',
    words: list('brand, logo, slogan, tagline, jingle, mascot, label, packaging, barcode, shelf, display, showroom, outlet, mall, chain, franchise, retail, wholesale, supplier, warehouse, delivery, shipping, refund, receipt, warranty, guarantee, checkout, cart, coupon, discount, bargain, deal, offer, bundle, voucher, clearance, auction, sale, profit, revenue, budget, loss, quota, invoice, investor, stock, share, startup, merger, partnership, competitor, rival, monopoly, demand, supply, niche, segment, target, audience, consumer, customer, client, survey, questionnaire, feedback, review, rating, testimonial, trend, viral, buzz, hype, influencer, sponsor, endorsement, ambassador, celebrity, billboard, banner, flyer, poster, brochure, catalogue, commercial, advert, headline, caption, copywriter, pitch, presentation, agency, campaign, launch, strategy, goal, growth, prototype, innovation, research, benchmark, positioning, persuasion, emotion, image, reputation, identity, message, story, tone, mission, vision, values, ethics, trust, scandal, crisis, apology, comeback, legacy, heritage, luxury, premium, quality, value, loyalty, reward, membership, subscription, trial, sample, freebie, newsletter, spam, cookie, click, traffic, keyword, hashtag, follower, post, content, blog, podcast, stream, channel, platform, feed, algorithm, data, analytics, funnel, lead, conversion, engagement, reach, awareness, network, booth, stand, fair, event, contract, negotiation, demographic, lifestyle, habit, impulse, preference, exclusive, edition, collection, vintage, sustainable, recycle'),
  },
  {
    id: 'travel', name: 'Travel & tourism',
    words: list('passport, visa, luggage, suitcase, backpack, ticket, boarding, gate, terminal, runway, pilot, cabin, crew, delay, layover, departure, arrival, customs, border, souvenir, guide, tour, cruise, ferry, harbour, island, beach, resort, hostel, hotel, reception, reservation, booking, itinerary, map, compass, journey, voyage, adventure, explorer, tourist, landmark, monument, museum, ruins, temple, castle, bridge, tunnel, highway, train, platform, carriage, subway, taxi, rental, currency, exchange, insurance, sunscreen, camp, tent, hike, trail, summit, valley, desert, jungle, glacier, waterfall, coast, cliff, postcard, camera, culture, cuisine, language, abroad, homesick, jet lag, round trip, check-in'),
  },
  {
    id: 'food', name: 'Food & cooking',
    words: list('recipe, ingredient, flour, dough, yeast, oven, grill, roast, boil, fry, bake, steam, slice, chop, peel, whisk, blender, kettle, pan, pot, lid, ladle, spoon, fork, plate, bowl, napkin, menu, waiter, chef, kitchen, pantry, fridge, freezer, spice, pepper, salt, sugar, honey, vinegar, sauce, gravy, soup, stew, salad, dessert, pastry, cake, pie, biscuit, crumb, cheese, butter, cream, yoghurt, egg, bacon, sausage, steak, chicken, seafood, lobster, shrimp, onion, garlic, ginger, lemon, cherry, grape, olive, nut, bean, rice, noodle, bread, toast, sandwich, picnic, feast, appetite, flavour, diet, vegetarian, leftovers, portion'),
  },
  {
    id: 'sports', name: 'Sports',
    words: list('athlete, coach, referee, umpire, captain, league, champion, trophy, medal, podium, record, score, goal, penalty, foul, tackle, pass, dribble, sprint, marathon, relay, hurdle, javelin, boxing, ring, glove, punch, wrestling, judo, karate, fencing, archery, target, bow, arrow, racket, net, court, pitch, field, track, pool, dive, lap, stroke, cycling, helmet, saddle, skate, ski, slope, snowboard, surf, wave, sail, paddle, climb, rope, gym, weights, stretch, injury, bench, substitute, fan, stadium, whistle, timeout, overtime, draw, victory, defeat, rival, season, transfer, contract, training, tournament, final, kick-off, jersey, mascot'),
  },
  {
    id: 'work', name: 'Jobs & the workplace',
    words: list('interview, CV, applicant, candidate, salary, wage, bonus, raise, promotion, manager, boss, employee, colleague, intern, trainee, shift, overtime, deadline, meeting, agenda, minutes, report, schedule, office, desk, uniform, badge, contract, freelance, career, skill, experience, reference, recruiter, union, strike, pension, retire, resign, fire, hire, commute, remote, laptop, printer, stapler, folder, inbox, memo, project, leader, mentor, task, client, accountant, lawyer, nurse, surgeon, architect, engineer, plumber, electrician, mechanic, carpenter, farmer, chef, journalist, teacher, firefighter, judge, scientist, designer, cashier, receptionist, headquarters, branch, staff, payroll, holiday, sick leave, teamwork, ladder'),
  },
  {
    id: 'tech', name: 'Technology',
    words: list('computer, laptop, tablet, screen, keyboard, mouse, cable, charger, battery, plug, socket, server, cloud, network, wifi, signal, router, password, account, profile, login, update, download, upload, file, folder, virus, hacker, firewall, backup, storage, memory, chip, processor, robot, drone, sensor, camera, printer, scanner, speaker, headphones, microphone, app, website, browser, search, link, button, icon, cursor, pixel, code, program, bug, crash, glitch, reboot, data, privacy, algorithm, satellite, smartphone, notification, message, video, stream, gadget, device, wireless, touchscreen, emoji, avatar, console, controller, virtual, digital, online, spam, cookie, tab, window, chat'),
  },
  {
    id: 'nature', name: 'Environment & nature',
    words: list('climate, weather, storm, flood, drought, wildfire, earthquake, volcano, tsunami, hurricane, tornado, glacier, iceberg, ocean, coral, reef, forest, jungle, desert, river, lake, wetland, soil, seed, root, leaf, branch, bark, flower, bee, butterfly, nest, wolf, bear, whale, shark, turtle, species, extinct, habitat, ecosystem, pollution, plastic, waste, recycle, compost, rubbish, landfill, smoke, smog, carbon, oxygen, energy, solar, wind, turbine, dam, fuel, oil, coal, battery, electric, emission, footprint, greenhouse, ozone, temperature, season, rainbow, cloud, thunder, lightning, fog, frost, snow, sunrise, horizon, planet, earth, moon, tide, cave'),
  },
  {
    id: 'media', name: 'Film & media',
    words: list('actor, director, producer, script, scene, sequel, trailer, premiere, cinema, ticket, popcorn, screen, camera, lens, studio, set, costume, makeup, stunt, villain, hero, plot, twist, ending, genre, comedy, drama, horror, thriller, romance, cartoon, animation, documentary, series, episode, season, channel, remote, award, trophy, critic, review, rating, audience, fan, celebrity, star, fame, interview, headline, newspaper, magazine, article, editor, reporter, journalist, news, broadcast, radio, podcast, playlist, album, song, band, concert, stage, microphone, spotlight, poster, subtitle, sound, soundtrack, scandal, rumour, paparazzi, influencer, viral, stream, red carpet, close-up, cast, role'),
  },
  {
    id: 'school', name: 'School & education',
    words: list('classroom, teacher, student, lesson, lecture, homework, exam, test, quiz, grade, mark, report, essay, project, deadline, library, textbook, notebook, pencil, eraser, ruler, chalk, board, desk, locker, uniform, timetable, break, lunch, canteen, playground, principal, tutor, degree, diploma, graduation, campus, university, college, scholarship, fees, dormitory, semester, term, subject, maths, history, geography, science, biology, chemistry, physics, literature, grammar, vocabulary, spelling, dictionary, translation, presentation, debate, research, experiment, laboratory, microscope, calculator, formula, answer, question, mistake, cheat, detention, absent, attendance, field trip, club, graduate, bell, backpack, revision, certificate'),
  },
  {
    id: 'general', name: 'General words',
    words: list('anchor, apple, bank, bat, bear, bell, bottle, bridge, button, camera, candle, castle, chair, cheese, circle, clock, cloud, coat, cookie, crown, desert, diamond, doctor, dragon, drum, egg, engine, feather, field, fire, flag, forest, garden, ghost, glass, glove, hammer, heart, honey, horse, ice, island, jacket, jungle, kettle, key, kite, knife, ladder, lamp, lemon, letter, lion, magnet, map, mask, match, mirror, moon, mountain, mouse, needle, nest, note, nurse, ocean, orange, palace, paper, park, pen, pencil, piano, pirate, planet, pocket, queen, rainbow, ring, river, robot, rocket, rose, saddle, salt, scale, school, shadow, shark, ship, silver, snow, spider, star, storm, sugar, table, ticket, tiger, tooth, torch, tower, train, tree, trunk, umbrella, valley, violin, volcano, wall, watch, whale, wheel, window, wing, winter, wizard, wolf, zebra'),
  },
];

export const themeById = id => THEMES.find(t => t.id === id) || THEMES[0];
