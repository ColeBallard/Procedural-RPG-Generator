from fastapi import APIRouter

from app import routes

router = APIRouter(tags=['scenarios'])

router.add_api_route('/api/seed/{seed_id}/scenario', routes.get_active_scenario, methods=['GET'])
router.add_api_route(
    '/api/seed/{seed_id}/scenario/{scenario_id}/action',
    routes.submit_scenario_action,
    methods=['POST'],
)
router.add_api_route(
    '/api/seed/{seed_id}/scenario/{scenario_id}/abort',
    routes.abort_scenario,
    methods=['POST'],
)
