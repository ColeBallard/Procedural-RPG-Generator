from fastapi import APIRouter

from app import routes

router = APIRouter(tags=['tts'])

router.add_api_route('/api/tts/{seed_id}/{entry_id}', routes.tts_for_entry, methods=['GET'])
