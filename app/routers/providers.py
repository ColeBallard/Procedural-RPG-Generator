from fastapi import APIRouter

from app import routes

router = APIRouter(tags=['providers'])

router.add_api_route('/api/settings', routes.get_settings, methods=['GET'])
router.add_api_route('/api/settings/save', routes.save_settings, methods=['POST'])
router.add_api_route('/api/llm/presets', routes.llm_presets, methods=['GET'])
router.add_api_route('/api/grok-key', routes.grok_key_status, methods=['GET'])
router.add_api_route('/api/llm-key', routes.grok_key_status, methods=['GET'])
router.add_api_route('/api/grok-key', routes.grok_key_set, methods=['POST'])
router.add_api_route('/api/llm-key', routes.grok_key_set, methods=['POST'])
router.add_api_route('/api/grok-key', routes.grok_key_clear, methods=['DELETE'])
router.add_api_route('/api/llm-key', routes.grok_key_clear, methods=['DELETE'])
router.add_api_route('/api/elevenlabs-key', routes.elevenlabs_key_status, methods=['GET'])
router.add_api_route('/api/elevenlabs-key', routes.elevenlabs_key_set, methods=['POST'])
router.add_api_route('/api/elevenlabs-key', routes.elevenlabs_key_clear, methods=['DELETE'])
