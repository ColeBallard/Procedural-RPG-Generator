from fastapi import APIRouter

from app import google_oauth, routes
from app.schemas import LoginRequest, SignupRequest

router = APIRouter(tags=['auth'])

router.add_api_route(
    '/auth/signup', routes.signup, methods=['POST'],
    openapi_extra={'requestBody': {'content': {'application/json': {'schema': SignupRequest.model_json_schema()}}}},
)
router.add_api_route(
    '/auth/login', routes.login, methods=['POST'],
    openapi_extra={'requestBody': {'content': {'application/json': {'schema': LoginRequest.model_json_schema()}}}},
)
router.add_api_route('/auth/logout', routes.logout, methods=['POST'])
router.add_api_route('/auth/check', routes.check_auth, methods=['GET'], operation_id='auth_check')
router.add_api_route('/auth/providers', google_oauth.auth_providers, methods=['GET'])
router.add_api_route('/auth/google/login', google_oauth.google_login, methods=['GET'])
router.add_api_route('/auth/google/callback', google_oauth.google_callback, methods=['GET'])
