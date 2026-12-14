import { apiSchemas } from '@workflow/contracts';
export function GET() {
  const schemas = apiSchemas();
  function endpoint(key: keyof typeof schemas) {
    return {
      post: {
        operationId: key + 'Command',
        summary:
          key === 'account'
            ? 'Authentication, profile and membership management'
            : 'Workflow drafts, test executions and schedules',
        description:
          'Send JSON from the matching local origin. The action field selects the command. Settings, profile, grant and revoke require the owner session and the owner workspace ID.',
        security: [{ session: [] }, {}],
        parameters:
          key === 'workspace'
            ? [
                {
                  in: 'header',
                  name: 'X-Relay-Workspace',
                  schema: { type: 'string' },
                  description: 'Use the workspace from who. Defaults to local-preview for guests.',
                },
              ]
            : [],
        requestBody: { required: true, content: { 'application/json': { schema: schemas[key] } } },
        responses: {
          200: {
            description: 'JSON result for the selected action',
            content: { 'application/json': { schema: { type: ['object', 'array'] } } },
          },
          ...(key === 'workspace' ? { 202: { description: 'Execution accepted' } } : {}),
          400: { description: 'Invalid command' },
          401: { description: 'Authentication required or failed' },
          403: { description: 'Origin, workspace or member rejected' },
          409: { description: 'Workspace or revision changed' },
          413: { description: 'Body too large' },
          503: { description: 'Local service unavailable' },
        },
      },
    };
  }
  return Response.json({
    openapi: '3.1.0',
    info: { title: 'Relay local preview', version: '0.1.0' },
    components: {
      securitySchemes: { session: { type: 'apiKey', in: 'cookie', name: 'relay_session' } },
    },
    paths: { '/api/account': endpoint('account'), '/api/workspace': endpoint('workspace') },
  });
}
