from fastapi import APIRouter

from app import routes

router = APIRouter(tags=['world'])

router.add_api_route('/create_seed', routes.create_seed, methods=['POST'])
router.add_api_route('/initialize_world_building', routes.initialize_world_building, methods=['POST'])
router.add_api_route('/initialize_world_building_stream', routes.initialize_world_building_stream, methods=['POST'])
router.add_api_route('/api/seeds', routes.list_seeds, methods=['GET'])
router.add_api_route('/api/world/{seed_id}', routes.get_world, methods=['GET'])
router.add_api_route('/api/world/{seed_id}/map', routes.get_world_map, methods=['GET'])
