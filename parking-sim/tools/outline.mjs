// Prints the plan view of a car model as [z, half-width] pairs for src/vehicle/specs.js.
// Run: node tools/outline.mjs coupe van
import { outlineOf } from '../tests/models.mjs';

for (const name of process.argv.slice(2)) console.log(name, JSON.stringify(await outlineOf(name)));
