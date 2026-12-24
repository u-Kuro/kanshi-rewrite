const MESSAGE_EVENT_TYPE = 'message';

type message_listener = (event: MessageEvent) => void;

export interface message_transport {
  post_message(message: unknown): void;
  subscribe(listener: (message: unknown) => void): () => void;
}

export interface message_endpoint {
  postMessage(message: unknown): void;
  addEventListener(type: typeof MESSAGE_EVENT_TYPE, listener: message_listener): void;
  removeEventListener(type: typeof MESSAGE_EVENT_TYPE, listener: message_listener): void;
}

export function create_port_transport(endpoint: message_endpoint): message_transport {
  return {
    post_message: (message: unknown): void => {
      endpoint.postMessage(message);
    },
    subscribe: (listener: (message: unknown) => void): (() => void) => {
      const handle_event: message_listener = (event: MessageEvent): void => {
        listener(event.data);
      };
      endpoint.addEventListener(MESSAGE_EVENT_TYPE, handle_event);
      return (): void => {
        endpoint.removeEventListener(MESSAGE_EVENT_TYPE, handle_event);
      };
    },
  };
}
