from fastapi import APIRouter

from app.spa import spa_index

router = APIRouter(tags=['pages'])

router.add_api_route('/', spa_index, methods=['GET'], operation_id='index_get')
