import { forward } from '../forward';
export function POST(req: Request) {
  return forward(req, 'workspace');
}
