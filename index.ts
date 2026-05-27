import EventEmitter from "events";

const HTML_SETUP = `
	<!DOCTYPE html>
	<html style="height: 100%;">
		<head>
			<title>chat</title>
		</head>
		<body style="height: 100%; margin: 0;">
			<div style="overflow-x: hidden; overflow-y: scroll; height: 100%; display: flex; flex-direction: column-reverse;">
				<div>
`;

const makeMessageElement = (message: ChatMessage) => `<div>${Bun.escapeHTML(message.message)}</div>`;

class ChatMessage {
	public message: string;

	public constructor(message: string) {
		this.message = message;
	}
}

class HistoryManager {
	public eventEmitter = new EventEmitter();
	public history: ChatMessage[] = [];

	public addMessage(message: ChatMessage) {
		this.history.push(message);
		this.eventEmitter.emit("message", message);
	}
}

const history = new HistoryManager();

Bun.serve({
	routes: {
		"/": {
			GET() {
				return new Response(`
					<!DOCTYPE html>
					<html>
						<head>
							<title>HTML Streaming Chat</title>
						</head>
						<body>
							<iframe style="display: block; border: none; height: 500px;" src="/chat"></iframe>
							<form method="post" enctype="multipart/form-data">
								<input type="text" name="message" autofocus />
								<input type="submit" value="Send" />
							</form>
						</body>
					</html>
				`, { headers: { "Content-Type": "text/html; charset=utf-8" } });
			},
			async POST(req) {
				if (req.body === null) return new Response(null, { status: 400 });
				const formData = await req.formData();
				const message = formData.get("message")?.valueOf();
				if (typeof message !== "string") return new Response(null, { status: 400 });
				history.addMessage(new ChatMessage(message));
				return new Response(null, { status: 303, headers: { "Location": "/" } });
			}
		},
		"/chat": {
			GET() {
				let listener: ((message: ChatMessage) => void) | undefined;
				let interval: ReturnType<typeof setInterval> | undefined;
				const stream: ReadableStream = new ReadableStream({
					start(controller) {
						controller.enqueue(HTML_SETUP);
						for (const message of history.history) {
							controller.enqueue(makeMessageElement(message));
						}
						listener = (message: ChatMessage) => {
							controller.enqueue(makeMessageElement(message));
						};
						history.eventEmitter.addListener("message", listener);
						interval = setInterval(() => controller.enqueue("\n"), 5000);
					},
					cancel() {
						if (listener) history.eventEmitter.removeListener("message", listener);
						if (interval) clearInterval(interval);
					}
				});
				return new Response(stream, { headers: { "Content-Type": "text/html; charset=utf-8" } });
			}
		}
	}
});
