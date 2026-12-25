.PHONY: up down restart logs load validate clean

up:
	docker compose up -d --build

down:
	docker compose down

restart: down up

logs:
	docker compose logs -f app

load:
	./scripts/load-test.sh

validate:
	docker run --rm -v "$(PWD)/observability/prometheus:/etc/prometheus" --entrypoint promtool prom/prometheus:v3.17.0 check config /etc/prometheus/prometheus.yml

clean:
	docker compose down -v --rmi local
