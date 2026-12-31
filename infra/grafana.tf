provider "grafana" {
  stack_id = 1985463
}

data "grafana_data_source" "prom" {
  uid = "grafanacloud-prom"
}

resource "grafana_folder" "kaze" {
  uid   = "kaze-movies"
  title = "Kaze Movies"
}

variable "alert_email" {
  description = "Email address for Grafana alert notifications"
  type        = string
  sensitive   = true
}

resource "grafana_apps_notifications_receiver_v1beta1" "kaze_email" {
  metadata {
    uid = "kaze-movies-email"
  }

  spec {
    title = "Kaze Movies email"

    email_v1 {
      uid       = "kaze-movies-email-v1"
      addresses = [var.alert_email]
    }
  }
}

resource "grafana_apps_dashboard_dashboard_v1beta1" "kaze_overview" {
  metadata {
    uid        = "kaze-movies-overview"
    folder_uid = grafana_folder.kaze.uid
  }

  spec {
    title = "Kaze Movies - Overview"
    json = jsonencode({
      uid           = "kaze-movies-overview"
      title         = "Kaze Movies - Overview"
      schemaVersion = 42
      panels = [
        {
          id      = 1
          type    = "text"
          title   = "Kaze Movies"
          gridPos = { h = 8, w = 24, x = 0, y = 0 }
          options = {
            mode    = "markdown"
            content = "## Kaze Movies\n\nThis dashboard is managed by Terraform.\n\n- **Prometheus data source:** ${data.grafana_data_source.prom.name} (`${data.grafana_data_source.prom.uid}`)\n\nApp metrics panels arrive in Phase 6 (app telemetry).\n"
          }
        }
      ]
    })
  }
}
