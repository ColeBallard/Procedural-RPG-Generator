from fastapi import APIRouter

from app import routes

router = APIRouter(tags=['pages'])

router.add_api_route('/', routes.index, methods=['GET'], operation_id='index_get')
router.add_api_route('/', routes.index, methods=['POST'], operation_id='index_post')
router.add_api_route('/templates/{filename:path}', routes.serve_template, methods=['GET'])
