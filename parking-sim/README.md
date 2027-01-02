# Realistic Car Parking Simulator

3D parking simulator on **Three.js + Vite**, with **Rapier** for the physics.
Done so far: stage 1 (the scene), stage 2 (a car with real physics, in a detailed car park),
stage 3 (30 parking tasks, crashes, stars, parking sensors, sound, menus), stage 4 (a garage with five cars),
stage 5 (a city with traffic, trips from address to address and a map),
stage 6 (damage: dents, scuffs, broken lamps, a weaker engine, and a workshop),
stage 7 (money and tuning), stage 8 (driving trials and races), stage 9 (night and weather),
stage 10 (petrol, a car wash, doors, bonnet and boot that open), stage 11 (gears by hand),
stage 12 (four plain domestic cars), stage 13 (more tasks, a living view from the cabin),
stage 14 (styling), stage 15 (fourteen cars), stage 16 (duels, a knockout, a race against the clock, a cup),
stage 17 (better graphics: soft shade, glow, a colour grade, new trees, blades of grass, woods and hills)
stage 18 (finer car bodies, lamps and paint; free tuning), stage 19 (free styling, rims and tints)
stage 20 (new cabins with their own materials, a centre screen with the map, a rear camera)
stage 21 (skid marks, tyre smoke, a horn)
stage 22 (a highway and a second city by the sea)
stage 23 (engines with a sound of their own; cars that mirror the street around them, deeper paint)
stage 24 (six cars in the manner of Uzbek streets, turn signals and hazard lights)
stage 25 (suspension: softer springs, anti-roll bars, uneven ground, speed bumps)
stage 26 (one real car instead of twenty invented ones: a BMW M4 Competition with a complete cabin)
stage 27 (a second one: a Mercedes E-Class W212 with four doors)
stage 28 (a third one: a Toyota Land Cruiser 200, a tall SUV with a tailgate),
stage 29 (the same real cars in the traffic, on the car parks and as rivals)
stage 30 (a new suspension: every wheel with its own spring, damper and tyre; height, springs and dampers can be set in the garage)
stage 31 (two more cars: a Porsche 911 Turbo S and an Audi A5 Sportback)
stage 32 (six more: Toyota GT86, Mercedes-AMG CLS, Audi RS e-tron GT, Rolls-Royce Ghost and Phantom, Toyota Innova)
and stage 33 (a third town with skyscrapers, a lake with a bridge, a hill with a tunnel; see docs/CITY.md)
and stage 34 (an interchange with a flyover and slip roads, the works north of the highway)
and stage 35 (two multi-storey car parks to drive in, a showroom, a shopping centre, a second car wash)
and stage 36 (the country: a village of wooden houses, fields, a windmill, a wood, two country roads)
and stage 37 (a completely new city for free driving, 4 x 4 km; see docs/METRO.md)
a twelfth car, an Audi R8 with the cabin of the Audi A5, a Ford Mustang Mach 1 of 1969, a
Toyota Supra of 1994 and a Lamborghini Gallardo of 2010, both with the cabin of the Audi A5.
Stage 37: a new model of tyres and slides (every wheel turns and slides by itself, five kinds of tyres, stability control).
Five more cars: Chevrolet Malibu, Gentra and Cobalt as they drive in Uzbekistan, a BMW M8 Competition and a Toyota Hilux.
Stage 38: twenty cars; daylight that falls into the cabins through their windows; a steering wheel that moves the way hands move it.

## Run

```bash
npm install
npm run dev      # dev server at http://localhost:5173 (also on your local network, for a phone)
npm run build    # production build into dist/
npm run preview  # serve the build at http://localhost:4173
npm test         # physics, rules, damage, tuning, traffic, the city, trials and races, and an autopilot that parks in every task; no browser needed
npm run test:levels -- 7 12   # only these tasks
npm run test:metro  # only the new city
npm run test:city   # only the traffic and the first map
npm run test:race   # only the trials and races
npm run model    # rebuild the parked cars and the extra rims (needs Blender 4)
npm run pack     # build plus a copy in preview/ for hosts that do not serve .glb files
```

Add `?q=low` or `?q=high` to the address to force a quality preset. By default phones use `low`.

## Controls

| Action | Keyboard and mouse | Phone |
| --- | --- | --- |
| Throttle, brake | W / S or the up / down arrows; S also reverses once the car has stopped | «Газ», «Тормоз»; press higher for more |
| Steering | A / D or the left / right arrows | turn the on-screen wheel |
| Reverse | hold S after stopping | the D / R selector |
| Gears by hand: up, down | X, Z | the two arrows beside P |
| Handbrake | Space | P |
| Next camera | C | «Камера» |
| Start the task again | R | «Заново» |
| Trials and races: back to the last gate | R | «На трассу» |
| Pause | Esc | the pause button |
| City: back on the wheels, back to the start | R, T | «На колёса», «На старт» |
| Headlights | L | the lamp button |
| Horn | H | the middle of the wheel |
| Turn signals (they spring back after the turn) | Q left, E right | the arrows above the wheel |
| Hazard lights | V | the triangle between the arrows |
| Burnout | gas and brake together, standing | the same |
| City: doors, bonnet, boot | O, or click the part of the car | the door button, or tap the car |
| City: fill up, wash | F | the button on the sheet |
| City map | M | tap the small map |
| Look around, zoom | drag, wheel | one finger, pinch |

Cameras: behind, high behind, top, cabin, free (rotate, pan and zoom around the car).

## The game

- 72 tasks in twelve chapters: nose first, tail first, cones, along the kerb, rush hour, in the city, night and bad weather, narrow yards between concrete blocks, from the cabin only, final exams, errands (car wash, market, up to the roof of a multi-storey car park), unfamiliar places at night and in the rain. A finished task opens the next one. Some tasks bring their own hour and weather (`sky`); afterwards the player's choice comes back.
- Garage: every car stands there with its photo, make and model (`src/ui/photos`, taken by `tools/photos.mjs` from the model viewer; run it again after a model or its first look changes).
- Parked means: all of the car inside the lines, facing the right way, standing still for 1.2 seconds.
- Touching a car, post, wall, barrier or cone ends the attempt. Kerbs and wheel stops may be touched.
- Three stars: one for parking, one for standing straight (20 cm, 3 degrees), one for the time.
- «Случайное место» makes a new task every time; «Кататься по городу» is the open city, without a crash screen.
- In the city a yellow route leads to an address: a place by the kerb, a car park or the filling station. Park there and the next
  address follows; any other place can be picked on the map. Hitting something or running a red light is a fault. The game
  counts the trips without faults in a row.
- One city, 4.1 x 3.7 km without loading screens, for everything: free driving, tasks and races. A centre with towers round a big
  roundabout, houses with gardens, blocks of flats, shops, showrooms, a car market, works, a village, a motorway ring with four
  interchanges, and an airfield for drifting. «В другой район» picks an address far away, «На аэродром, дрифт» leads to the airfield.
  The plan is in `docs/METRO.md`. Tasks start at the supermarket in Северный and then move to real streets, yards and car parks;
  races run on closed streets, trials and the drift on the airfield.
- Crashes dent the car where it was hit. In the city the damage stays: a hard frontal crash weakens the engine, a hit at a
  front wheel makes the car pull to one side. The workshop next to the filling station repairs it: drive there and stop, or
  call the tow truck from the pause screen. Tasks always start with a whole car.
- «Испытания и гонки»: nineteen contests on closed streets. Four trials against the clock (slalom, stop box, reversing, figure of eight),
  a drift for points, eight races against three to five rivals (one in the rain, one at night, one through the country and the village, one over four kilometres of motorway), and a drive through open traffic.
  With rules of their own: a quarter mile and a duel against one rival, a knockout where the last of every lap is out, gates that add
  seconds to a clock. The rivals of the first three are matched to the player's car. A cup adds up the points of three races. Gold, silver and bronze pay a prize once,
  a better medal pays the difference. A cone costs 2 s, a touched car 5 s. Afterwards the car is repaired for free.
- The garage («Гараж») has twenty cars, from a Chevrolet Cobalt to a six-metre Rolls-Royce Phantom and an electric Audi RS e-tron GT, all yours from the start. Paint, rims and window tints are free. The «Тюнинг» tab improves the chosen car.
  The «Стайлинг» tab changes its looks: how high they sit, spoilers, stickers and words on the glass. 
- «Погода» sets the hour (day, sunset, night) and the weather (clear, cloudy, rain, fog), from the start screen or from the pause;
  it can also change before every drive. In the rain ordinary tyres hold 18% less, contests against the clock allow 8% more time.
  Trips in the dark, in rain or fog pay up to 20% more.
- Petrol is used in the city only. Stop at a pump and fill up; ten litres are there even without money. With an empty tank the car
  crawls on, and ten litres can be delivered. Driving makes the car dirty, rain and grass more so. The car wash next to the
  workshop cleans it for 300 ₽, and a clean car earns 10% more on trips. Tasks and contests need no petrol.
- «Механическая коробка» in the settings: R, N and all forward gears are changed by hand, the clutch works by itself. An arrow in the
  instruments says when to shift. Too high a gear pulls badly, a low one holds the car back, and the limiter stops the revs.
- Doors, bonnet and boot open in the garage and in the city while the car stands. A door opens only as far as there is room.
  They shut when the car drives off.
- In the view from the cabin the driver's head is alive («Живая камера в салоне»): it is thrown forward by the brakes, leans out of bends,
  nods over kerbs, trembles with the engine and looks into the bend; speed widens the picture, a hard crash blurs it for a moment.
  Two dice swing under the mirror («Кубики на зеркале»). Both can be switched off; the camera starts still if the system asks for less motion.
- Progress, the chosen car and settings are kept in the browser's localStorage under `parking-sim`.

## What is in it

- **The Mercedes.** By Peter_D, see `CREDITS.md`. `tools/mercedes/pictures.py` cuts the small pictures out of the original's and notes
  which colour is where, `tools/mercedes/convert.mjs` sorts the faces by that and halves their number. What both scripts need is in `tools/cars/lib.mjs`.
- **The other cars.** By several authors, see `CREDITS.md`. Their scripts share `tools/cars/build.mjs`: a script says what each piece
  is, the builder thins it out, hangs it on its door or lid and writes the file. `tools/cars/measure.mjs ID` prints the numbers `specs.js` and `styling.js` need.
- **The Land Cruiser.** By Jean-llace cars™, see `CREDITS.md`. `tools/landcruiser/convert.mjs` sorts the pieces by mesh and place, cuts their number
  to a third and adds the engine bay. Its faces point both ways in the original, so its materials are two-sided; the screen and the mirror are turned round.
- **The BMW.** A detailed model of a BMW M4 Competition (98,000 triangles) by Ricy, see `CREDITS.md`. `tools/bmw/convert.mjs` makes it fit the
  game: bonnet, boot lid and doors open, with an engine bay and a boot behind them, 27 materials are merged into a few draw calls, wheels, brakes
  and steering wheel turn. Live gauges, a centre screen and three working mirrors. The original wheels or eight other designs.
- **Parked cars, traffic and rivals.** The same three real cars, made lighter: `tools/traffic/make.mjs` looks at each model from 90 sides, keeps
  what can be seen, and thins it out to 19,000, 4,200 and 1,100 triangles. Rivals have milder engines than the player's cars. The buses are built in code.
- **City.** 79 roads (67 km), 130 junctions, 7 bridges, about 2000 houses, 72 pumps, 9 workshops, 4 washes, 4 showrooms, 4 car
  parks with floors, 3400 places to park. Everything follows from the roads and districts in `src/metro/map.js` and `lots.js`.
- **Traffic.** 42 cars and buses (26 on phones) that keep their distance, obey lights and right of way, signal, brake for the player,
  honk, give way when they are hit and then drive on.
- **Night and weather.** One table (`src/world/atmosphere.js`) gives light, haze and grip for all twelve combinations. Street lamps
  are painted into one light map that all materials read, windows and signs light up, traffic drives with headlights. In the rain the
  road mirrors the street, puddles stand on it, drops run over the windows and the wipers wipe them.
- **Rivals.** Real cars with the same physics as the player's, driven along a computed racing line. They pass, keep off, wait
  before bends, and ease off a little when they are far ahead. For the drift the player's car gets more steering lock; the mode DRIFT and the rest are up to the driver.
- **Money.** A new star pays 1000 ₽, a trip pays by its length: more without faults, half with one. Repairs and the tow truck
  cost money, but never more than there is. Everything in the garage is free.
- **Suspension.** Every wheel is a mass of its own between two springs: the tyre below, the spring of the car above, with a damper
  that gives way more slowly on the way back, rubber stops and anti-roll bars. It is worked out eight times per physics step and
  pushes on the body, so squat, dive and lean come out of the forces. Each car has its own numbers; the garage changes height,
  springs and dampers.
- **Tyres and slides.** `Tyres.js` works out every tyre by itself: its tread bends like the hairs of a brush, pulls and holds sideways
  out of one budget, holds best shortly before it slides and less when it does. Every wheel turns with its own speed, driven through
  the differentials of front, rear or all-wheel drive, so too much gas, the brake or the handbrake can break it loose. Where the load
  goes the grip goes. Nothing helps from outside, and nothing but the player turns the front wheels: there is no counter-steering
  assist, no castor and no brake that catches the tail, so a slide is held with the steering and the gas or it becomes a spin.
  Five kinds of tyres (`compounds.js`) are chosen in the garage for each car.
- **Rubber** (`Rubber.js`, `TyreShape.js`). A tyre is a turned profile with the lettering and the tread of its size; it flattens where it
  stands, leans over in a bend and sinks without air. Slides and locked wheels wear it, a bald one holds less, most of all in the rain.
  A hard blow from a kerb, a splinter or a bald spot lets the air out: the car sinks at that corner and pulls to its side. Stop and fit
  the spare wheel (free), or get new tyres at the workshop or in the garage. Every car keeps its tyres in the city; tasks and contests are driven on new ones.
- **Marks on the road** (`TyreTrails.js`): ribs, streaks and frayed edges, the stones of the asphalt show through, broad forwards and narrower sideways.
- **Modes of driving** (`modes.js`): NORMAL, DRIFT, SPORT and RACE, kept for each car. Switched in the garage tab «Ходовая», on the pause
  screen, with the button under the speedometer or the key `B`, also at full speed. A mode changes the numbers of the real physics: gas
  pedal, gear changes, speed of the steering, springs and dampers, traction control, ABS, the grip of the rear tyres. In DRIFT the wheels
  always follow the steering one to one; in the others the full lock gets smaller with the speed. DRIFT has settings of its own for each car
  (`modeOf`): how far the wheels turn, how quick the steering and the on-screen wheel are, how sharp the gas is, how readily the body turns round; three presets set them at once.
  In a slide a gauge shows where the car goes and where the front wheels point; it never turns them. «Корма срывается» moves the grip of
  each car's tail by up to three steps on top.
- **Number plates** (`plates.js`, `PlateMount.js`). The one-row plates of Uzbekistan, 520 x 110 mm: a private car has `01 A 123 BC`, an organisation
  `01 123 ABC`; the two are never mixed, the letter I and the digits 000 are refused. The symbols, their sizes and places follow the plates
  that are issued (heavy type, code 56 mm, the rest 75 mm high); they are strokes drawn in code, pressed out with a
  normal map; the sheet and its black holder are real geometry that follows dents, throws a shadow and is lit by a lamp at the back. The garage tab
  «Номер» edits them with a live picture, every car keeps its own. Parked cars, traffic and buses (an organisation) wear random ones.
- **Tuning.** Engine, brakes, suspension with tyres, and weight, three steps each, free and reversible. It changes the numbers of the physics;
  the figures in the garage are computed from the same numbers. Saves from before keep stars, medals and money and open with the BMW.
- **Damage.** Place, direction and force of a crash come from the physics. All parts of the body follow one smooth field, so
  lamps, glass and bumpers stay together. Scratches, cracks and broken lamps are drawn by the shaders. Parked and driving cars
  get dents, too.
- **What opens.** The parts are cut out of the body, with an engine bay and a boot behind them. Every vertex
  carries the number of its part, and the shader turns it, so an open car costs no more draw calls than a shut one.
- **Dirt and car wash.** Dust, foam and water are painted by the shaders in front of and behind the brushes of a moving gantry.
- **Suspension.** Every car has its own springs, dampers and anti-roll bars. It squats, dives, leans and nods over speed bumps;
  the wheels move in their arches and stay on the road. Speed bumps in the city (taken away for tasks and contests),
  long gentle waves in the asphalt and rough lawns (`src/city/ground.js`). `src/core/FrameClock.js` evens out the time between
  two pictures, so that the street does not seem to shake. The traffic slows down for the bumps, too.
- **Physics.** Torque curve and automatic gearbox, reverse, handbrake, tyre slip.
  Kerbs, wheel stops, posts, trees, walls and parked cars are solid.
- **Supermarket.** The first tasks take place on its car park (`src/world/layout.js`, set into the city by `src/metro/Market.js`): 231 cells in
  seven rows with one-way aisles, numbers, worn paint, accessible bays, islands, lamps, signs, trolley shelters.
- **Phones.** Fewer parked cars and less traffic, smaller shadows, lighter models at a distance, and a resolution that adapts to the frame rate.

All textures are generated in code, apart from those of the BMW and the Mercedes. The BMW
and the Mercedes are downloaded models with a few small pictures of their own (`src/vehicle/*Pictures.js`), the other three are without.

## Structure

```
index.html, vite.config.js    page with the HUD markup; dev server and build settings
src/main.js                   entry: WebGL check, starts the game
src/core/Game.js              renderer, scene, loading, main loop
src/core/Post.js              soft shade, glow and colour grade after the scene is drawn
src/core/Care.js              petrol, washing and opening parts: joins rules, car, scenery and buttons
src/core/Quality.js           device detection, quality presets, adaptive resolution
src/controls/                 DriveInput (keys, wheel, pedals), CameraController (five cameras), HeadMotion (what the driver feels in the cabin)
src/game/levels.js            the tasks: place, start, cars, cones, gates, star time. Add a task here
src/game/money.js             what tasks and trips pay, what repairs cost
src/game/upkeep.js            what petrol and washing cost, how fast a car gets dirty; no rendering
src/game/                     Session (rules), Progress (saved results, wallet, purchases), Marker (what glows), Obstacles (cones, barriers)
src/metro/map.js, graph.js, shape.js, network.js   the city as numbers: roads, junctions, lanes
src/metro/lots.js, layout.js  what stands where; site.js: what the game asks about the city; routes.js: the way from place to place
src/metro/Metro.js, Streets, Town, Prefabs, things, Herd, countryside   its looks
src/city/here.js              lets the rest of the game ask about the city (site.js)
src/city/decks.js              the multi-storey car parks as numbers: floors, ramps, places, the way from floor to floor
src/city/CarParks.js, Showroom.js, Boards.js   their looks, the car showroom, lit signs
src/city/Workshop.js     the car workshop: open bays, the lift, the bench
src/city/Industry.js           warehouses, power station, tanks, containers, factory, lorries, steam
src/city/Skyscrapers.js        glass towers with lit windows
src/city/                     ways (lanes, lights), Traffic (who drives how), TrafficBodies (physics), TrafficCars (looks),
                              CityDrive (trips and faults), trip, Buildings, Village, SpeedBumps,
                              CarWash (building and gantry), Hose (from the pump to the car)
src/race/events.js            the nineteen contests: courses, medals, prizes, rivals. Add one here
src/race/                     track (racing line), Pilot (drives along it), Rivals, Contest (rules), Course, boards, cones
src/audio/Sound.js            starter, turbine, tyres, wind, sensors, crash, other cars; all synthesised
src/audio/engines.js          works out loops of every engine, cylinder by cylinder; EngineVoice.js plays and blends them
src/ui/                       Hud (instruments), Menu (all screens), races (screens of the contests), Radar (parking sensors picture), CityMap,
                              CareSheet (what can be done with a standing car)
src/physics/PhysicsWorld.js   Rapier world built from the scenery's list of solids; fixed 60 Hz steps
src/vehicle/                  VehiclePhysics + Drivetrain (simulation), CarModel + materials (looks),
                              Damage (what a crash does, no rendering), bodywork (shows it), Panels (what opens), coat (shader parts for panels, dirt, foam), Debris (bits, smoke),
                              Instruments, Mirrors, Headlights, Wipers, Sensors, Vehicle (joins both), Suspension (springs, dampers, tyres), tuning (upgrades, settings of the springs), styling (spoilers, stickers: data), Spoilers, Stickers, specs (all numbers of the cars,
                              colours, rims, tints)
src/world/layout.js           the supermarket's car park: stalls, aisles, kerbs. Plain numbers, no rendering
src/world/                    what the city is drawn with:
  Paving, ParkingLot, Roads     asphalt, kerbs, sidewalks, markings
  Props, signs, Shop, City      lamps, signs, shelters, the supermarket, blocks of flats
  Greenery, ParkedCars          trees, hedges; parked cars (three levels of detail)
  SkyEnvironment, Lighting      sky with clouds, reflections, sun and shadows
  atmosphere                    numbers for every hour and weather, no rendering
  ambience, Glare               light of street lamps and windows, shared by all materials
  Surroundings                  pictures of the street around the car, mirrored by paint, glass and chrome
  WetGround, Rain               wet road with its mirror image, drops and splashes
  geometry, textures, groundMaps  shared helpers
tools/traffic/make.mjs        makes parked.glb, the light cars of the car park, the traffic and the races, from the player's models
tools/mercedes/               the same for the Mercedes: pictures.py, then convert.mjs
tools/landcruiser/convert.mjs the same for the Land Cruiser
tools/porsche, audi, r8, mustang, supra, gallardo, gt86, cls, etron, ghost, phantom, innova, malibu, gentra, cobalt, m8  the same for the other cars
tools/cars/                   what these share: lists, builder, measuring (measure, numbers), unpacking a .glb (plain)
tools/bmw/convert.mjs         turns the downloaded BMW into public/models/bmw.glb
tools/blender/                make_cars.py: generates wheels.glb (and, by name, the former cars). car_specs (numbers), player_car (the body), cabin (everything inside), panels (doors, bonnet, boot), wheels, carlib
tools/outline.mjs             measures a model's outline for src/vehicle/specs.js
tools/model-viewer.html       looks at one model, open /tools/model-viewer.html while the dev server runs
tools/pack-preview.mjs        used by npm run pack
tests/physics.test.mjs        acceleration, braking, cornering, crashes, kerbs, and the car park plan
tests/suspension.test.mjs     every wheel for itself, squat, dive, lean, no trembling, all extremes of the settings
tests/rules.test.mjs          what counts as parked and as a crash, stars, opening of tasks and cars, models against specs
tests/traffic.test.mjs        ten minutes of traffic: no touch, no red light, no endless waiting
tests/decks.test.mjs          every car drives up a car park to the roof, parks and comes down again
tests/metro.test.mjs, metrodrive.test.mjs   the city: plan, places, routes; an autopilot drives through it with real physics
tests/city.test.mjs           free lanes and places, routes, drives through the traffic, accidents, trips
tests/race.test.mjs           every contest is driven with several cars; rules, medals, prizes
tests/styling.test.mjs        spoilers fit the bodywork, lowered cars drive, the garage keeps the styling
tests/tuning.test.mjs         each step of tuning is felt, the garage's figures are true, no car tips over
tests/upkeep.test.mjs         petrol, dirt, the wash, saves, and doors beside a wall
tests/sound.test.mjs          pitch, loudness and seams of all engine loops
tests/signals.test.mjs        turn signals spring back after a turn; every car has its amber lamps
tests/road.test.mjs           the springs of every car over speed bumps, asphalt and lawns
tests/plates.test.mjs         the formats of the number plates, their saving, and that no panel hides one on any car
tests/handling.test.mjs       every car: calm driving, a swerve, hard braking, pulling away, a held slide and the way out, kinds of tyres
tests/rubber.test.mjs         wear, punctures at kerbs and not at speed bumps, driving on a flat tyre, saving
tests/tyres.test.mjs          which wheels slide when (marks and smoke), burnout, the horn in the traffic
tests/cabin.test.mjs          the driver's head and the dice under the mirror: right direction, never outside the cabin
tests/gears.test.mjs          gears by hand on every car: as quick as the automatic, refusals, neutral, engine braking
tests/damage.test.mjs         crashes: where the dents are, how bad, what gets worse, repairs
tests/levels.test.mjs         finds a way for every task (autopilot.mjs) and drives it with the real physics
```

Units are metres: x points east, z south, y up. In car space +z is forward and +x is left.
`window.__game.stats()` in the console shows draw calls, triangles and the quality preset.

To add a car: describe it in `tools/blender/car_specs.py` (`PLAYERS`), run `npm run model -- NAME`, measure it with
`node tools/outline.mjs NAME`, add its numbers to `CARS` in `src/vehicle/specs.js`, then run the tests.
