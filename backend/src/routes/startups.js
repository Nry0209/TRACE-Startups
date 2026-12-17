import { Router } from 'express';
import { getStartups } from '../services/startupService.js';

const router = Router();

router.get('/', async (req, res, next) => {
  try {
    const { domain, search, q, businessStage, stage, angelXAlumni, status } = req.query;
    const result = await getStartups({
      domain,
      search,
      q,
      businessStage,
      stage,
      angelXAlumni,
      status,
    });
    res.json(result);
  } catch (error) {
    next(error);
  }
});

export default router;
