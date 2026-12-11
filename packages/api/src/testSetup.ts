// tsyringe needs the Reflect polyfill before any decorated class loads. The
// server entry gets it from services/index.ts; tests import Impls directly.
import "reflect-metadata";
