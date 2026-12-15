import { Router } from 'express';
import { listCatalog } from '../locations/listing';

export const restaurants = Router();
restaurants.get('/restaurants', listCatalog('restaurants'));
