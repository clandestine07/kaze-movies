terraform {
  required_version = ">= 1.17.0"

  required_providers {
    github = {
      source  = "integrations/github"
      version = "~> 6.13"
    }

    grafana = {
      source  = "grafana/grafana"
      version = "~> 5.3"
    }

    uptimerobot = {
      source  = "uptimerobot/uptimerobot"
      version = "~> 1.16"
    }
  }
}
