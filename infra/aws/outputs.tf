output "app_url" {
  description = "Public HTTPS address of the app."
  value       = "https://${aws_cloudfront_distribution.app.domain_name}"
}

output "server_id" {
  description = "Id of the server."
  value       = aws_instance.app.id
}
