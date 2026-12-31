provider "uptimerobot" {}

resource "uptimerobot_alert_contact" "kaze_email" {
  name                    = "Kaze Movies alert email"
  type                    = "email"
  notification_events     = "up_and_down"
  ssl_expiration_reminder = false
  is_active               = true
}

resource "uptimerobot_monitor" "kaze_health" {
  name     = "Kaze Movies - health"
  type     = "KEYWORD"
  url      = "https://kaze-movies.onrender.com/api/health"
  interval = 300
  timeout  = 30

  auth_type                    = "NONE"
  follow_redirections          = true
  response_time_threshold_mode = "off"

  keyword_type      = "ALERT_NOT_EXISTS"
  keyword_value     = "\"status\":\"ok\""
  keyword_case_type = "CaseInsensitive"
  http_method_type  = "GET"

  assigned_alert_contacts = [
    {
      alert_contact_id = "9217059"
      threshold        = 0
      recurrence       = 0
    }
  ]
}
