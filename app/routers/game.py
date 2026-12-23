from fastapi import APIRouter

from app import routes

router = APIRouter(tags=['game'])

router.add_api_route('/api/seed/{seed_id}/suggestions', routes.get_suggestions, methods=['GET'])
router.add_api_route('/api/seed/{seed_id}/turn', routes.submit_turn, methods=['POST'])
router.add_api_route('/api/seed/{seed_id}/turn/stream', routes.submit_turn_stream, methods=['POST'])
router.add_api_route('/api/seed/{seed_id}/travel', routes.submit_travel, methods=['POST'])
router.add_api_route('/analyze_stereotype', routes.analyze_stereotype, methods=['POST'])
