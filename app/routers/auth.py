from fastapi import APIRouter

from app import routes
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
