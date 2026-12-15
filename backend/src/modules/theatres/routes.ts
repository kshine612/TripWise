import { Router } from 'express';
import { listCatalog } from '../locations/listing';

export const theatres = Router();
theatres.get('/theatres', listCatalog('shows'));
